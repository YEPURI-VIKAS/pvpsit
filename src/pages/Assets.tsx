import { useState, useEffect } from 'react';
import { Plus, Search, Filter, Download, Monitor, Cpu, Armchair, BookOpen, Wifi, Volume2 } from 'lucide-react';
import Modal from '../components/ui/Modal';
import { api, uploadImage } from '../lib/api';
import { useAuth } from '../context/AuthContext';

type Asset = {
  id: string;
  name: string;
  category: string;
  location: string;
  status: string;
  purchaseDate: string;
  image?: string;
};

const Assets = () => {
  const [assets, setAssets] = useState<Asset[]>([]);
  const { user } = useAuth();
  const isAdmin = user?.user_metadata?.role === 'Admin';
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');

  useEffect(() => {
    fetchAssets();
  }, []);

  const fetchAssets = async () => {
    try {
      const data = await api.get<Asset[]>('/assets');
      setAssets(data);
    } catch (error) {
      console.error('Error fetching assets:', error);
    } finally {
      setLoading(false);
    }
  };

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [newAsset, setNewAsset] = useState({
    name: '',
    category: 'Computer',
    location: '',
    status: 'Active',
    purchaseDate: '',
    image: '',
  });

  const [selectedAsset, setSelectedAsset] = useState<Asset | null>(null);
  const [isViewModalOpen, setIsViewModalOpen] = useState(false);
  const [uploading, setUploading] = useState(false);

  const handleAddAssetFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      setUploading(true);
      const url = await uploadImage(file, 'facility-photos');
      setNewAsset((prev) => ({ ...prev, image: url }));
    } catch (err: any) {
      console.error(err);
      alert('Upload failed: ' + err.message);
    } finally {
      setUploading(false);
    }
  };

  const handleEditAssetFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      setUploading(true);
      const url = await uploadImage(file, 'facility-photos');
      if (selectedAsset) {
        const updated = await api.patch<Asset>(`/assets/${selectedAsset.id}`, {
          ...selectedAsset,
          image: url,
        });
        setAssets((prev) => prev.map((a) => (a.id === selectedAsset.id ? updated : a)));
        setSelectedAsset(updated);
        window.dispatchEvent(
          new CustomEvent('pvpsit_show_toast', {
            detail: { title: 'Photo updated', desc: `Updated photo for ${selectedAsset.name}` },
          })
        );
      }
    } catch (err: any) {
      console.error(err);
      alert('Upload failed: ' + err.message);
    } finally {
      setUploading(false);
    }
  };

  const getIcon = (category: string) => {
    switch (category) {
      case 'Computer':
        return <Monitor size={16} strokeWidth={1.5} className="text-[#4b5565]" />;
      case 'Electronics':
        return <Cpu size={16} strokeWidth={1.5} className="text-[#4b5565]" />;
      case 'Equipment':
        return <BookOpen size={16} strokeWidth={1.5} className="text-[#4b5565]" />;
      case 'Furniture':
        return <Armchair size={16} strokeWidth={1.5} className="text-[#4b5565]" />;
      case 'Network':
        return <Wifi size={16} strokeWidth={1.5} className="text-[#4b5565]" />;
      case 'Audio':
        return <Volume2 size={16} strokeWidth={1.5} className="text-[#4b5565]" />;
      default:
        return <Monitor size={16} strokeWidth={1.5} className="text-[#4b5565]" />;
    }
  };

  const handleAddAsset = async (e: React.FormEvent) => {
    e.preventDefault();
    const id = `AST-${Math.floor(Math.random() * 10000)}`;

    const dateToUse = newAsset.purchaseDate
      ? new Date(newAsset.purchaseDate).toLocaleDateString('en-US', {
          month: 'short',
          day: '2-digit',
          year: 'numeric',
        })
      : new Date().toLocaleDateString('en-US', {
          month: 'short',
          day: '2-digit',
          year: 'numeric',
        });

    const assetToInsert = {
      id,
      name: newAsset.name,
      category: newAsset.category,
      location: newAsset.location,
      status: newAsset.status,
      purchaseDate: dateToUse,
      image: newAsset.image,
    };

    try {
      const saved = await api.post<Asset>('/assets', assetToInsert);
      setAssets([saved, ...assets]);

      if (!isAdmin) {
        window.dispatchEvent(
          new CustomEvent('pvpsit_show_toast', {
            detail: { title: 'Asset added', desc: `${assetToInsert.name} added to inventory.` },
          })
        );
      }

      setIsModalOpen(false);
      setNewAsset({
        name: '',
        category: 'Computer',
        location: '',
        status: 'Active',
        purchaseDate: '',
        image: '',
      });
    } catch (error) {
      console.error('Error adding asset:', error);
      alert('Failed to add asset.');
    }
  };

  const handleViewDetails = (asset: Asset) => {
    setSelectedAsset(asset);
    setIsViewModalOpen(true);
  };

  const handleDeleteAsset = async (id: string) => {
    if (!window.confirm('Are you sure you want to delete this asset?')) return;
    try {
      await api.delete(`/assets/${id}`);
      setAssets((prev) => prev.filter((a) => a.id !== id));

      if (!isAdmin) {
        window.dispatchEvent(
          new CustomEvent('pvpsit_show_toast', {
            detail: { title: 'Asset removed', desc: `Asset ${id} deleted.` },
          })
        );
      }
    } catch (error) {
      console.error('Error deleting asset:', error);
      alert('Failed to delete asset.');
    }
  };

  const handleExport = () => {
    const headers = ['Asset ID', 'Name', 'Category', 'Location', 'Status', 'Date Added'];
    const rows = assets
      .map((a) => `"${a.id}","${a.name}","${a.category}","${a.location}","${a.status}","${a.purchaseDate}"`)
      .join('\n');
    const csvContent = 'data:text/csv;charset=utf-8,' + headers.join(',') + '\n' + rows;
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `assets_report_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const filteredAssets = assets.filter(
    (a) =>
      (categoryFilter === 'All' || a.category === categoryFilter) &&
      (statusFilter === 'All' || a.status === statusFilter) &&
      (a.id.toLowerCase().includes(searchQuery.toLowerCase()) ||
        a.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        a.location.toLowerCase().includes(searchQuery.toLowerCase()))
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-[28px] leading-[1.15] font-medium text-[#111827]">Assets</h1>
          <p className="text-[14px] text-[#4b5565] mt-1">Departmental equipment and furniture registry</p>
        </div>
        <div className="flex flex-wrap gap-2.5 w-full sm:w-auto shrink-0">
          <button
            type="button"
            onClick={handleExport}
            className="h-9 px-3.5 rounded-[8px] bg-white border border-[#111827]/[0.12] hover:bg-[#eceff4]/60 text-[#111827] text-[13px] font-medium flex items-center justify-center gap-2 transition-colors duration-150 flex-1 sm:flex-none cursor-pointer"
          >
            <Download size={16} strokeWidth={1.5} className="text-[#4b5565]" />
            <span>Export CSV</span>
          </button>
          {isAdmin && (
            <button
              type="button"
              onClick={() => setIsModalOpen(true)}
              className="h-9 px-4 rounded-[8px] bg-[#111827] hover:bg-[#27272a] active:scale-[0.98] text-white text-[13px] font-medium flex items-center justify-center gap-2 transition-[background-color,transform] duration-150 flex-1 sm:flex-none cursor-pointer"
            >
              <Plus size={16} strokeWidth={1.5} />
              <span>Add asset</span>
            </button>
          )}
        </div>
      </div>

      <div className="surface-card rounded-[12px] p-5 space-y-5">
        <div className="flex flex-col md:flex-row gap-3">
          <div className="relative flex-1">
            <Search
              className="absolute left-3 top-1/2 -translate-y-1/2 text-[#6b7487] pointer-events-none"
              size={16}
              strokeWidth={1.5}
            />
            <input
              type="text"
              placeholder="Search assets"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full h-9 bg-[#f5f7fa] border border-[#111827]/[0.08] rounded-[8px] pl-9 pr-3 text-[14px] text-[#111827] placeholder-[#6b7487] outline-none focus:bg-white focus:border-[#111827] focus:ring-2 focus:ring-[#111827]/15 transition-[background-color,border-color,box-shadow] duration-150"
            />
          </div>
          <div className="flex gap-2.5 flex-wrap">
            <div className="h-9 px-3 bg-[#f5f7fa] border border-[#111827]/[0.08] rounded-[8px] flex items-center gap-2">
              <Filter size={15} strokeWidth={1.5} className="text-[#6b7487]" />
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                aria-label="Filter by category"
                className="bg-transparent border-none outline-none cursor-pointer text-[13px] font-medium text-[#111827]"
              >
                <option value="All">Category: All</option>
                <option value="Computer">Computer</option>
                <option value="Electronics">Electronics</option>
                <option value="Equipment">Equipment</option>
                <option value="Furniture">Furniture</option>
                <option value="Network">Network</option>
                <option value="Audio">Audio</option>
                <option value="Other">Other</option>
              </select>
            </div>
            <div className="h-9 px-3 bg-[#f5f7fa] border border-[#111827]/[0.08] rounded-[8px] flex items-center gap-2">
              <Filter size={15} strokeWidth={1.5} className="text-[#6b7487]" />
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                aria-label="Filter by status"
                className="bg-transparent border-none outline-none cursor-pointer text-[13px] font-medium text-[#111827]"
              >
                <option value="All">Status: All</option>
                <option value="Active">Active</option>
                <option value="Maintenance">Maintenance</option>
                <option value="Retired">Retired</option>
              </select>
            </div>
          </div>
        </div>

        {loading ? (
          <div className="flex justify-center items-center py-20">
            <div className="w-6 h-6 border-2 border-[#111827] border-t-transparent rounded-full animate-spin" />
          </div>
        ) : filteredAssets.length === 0 ? (
          <div className="text-center py-14 text-[#6b7487] text-[14px]">No assets match your filter</div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {filteredAssets.map((asset) => (
              <div
                key={asset.id}
                onClick={() => handleViewDetails(asset)}
                className="border border-[#111827]/[0.08] rounded-[12px] overflow-hidden hover:border-[#111827]/20 transition-[border-color] duration-150 cursor-pointer bg-white flex flex-col h-full"
              >
                {asset.image ? (
                  <div
                    className="h-32 bg-cover bg-center border-b border-[#111827]/[0.08] shrink-0"
                    style={{ backgroundImage: `url(${asset.image})` }}
                  />
                ) : (
                  <div className="h-24 bg-[#f5f7fa] flex items-center justify-center border-b border-[#111827]/[0.08] shrink-0">
                    <div className="w-10 h-10 rounded-[8px] bg-white border border-[#111827]/[0.08] flex items-center justify-center">
                      {getIcon(asset.category)}
                    </div>
                  </div>
                )}

                <div className="p-4 flex-1 flex flex-col">
                  <div className="flex justify-between items-start gap-2 mb-3">
                    <div className="min-w-0">
                      <h3 className="font-medium text-[15px] text-[#111827] truncate">{asset.name}</h3>
                      <p className="text-[12px] text-[#6b7487] font-mono tabular-nums mt-0.5">{asset.id}</p>
                    </div>
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDeleteAsset(asset.id);
                        }}
                        className="text-[#dc2626] hover:bg-[#dc2626]/[0.08] text-[12px] font-medium px-2 py-1 rounded-[6px] transition-colors duration-150 shrink-0 cursor-pointer"
                      >
                        Delete
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-y-2.5 mt-auto pt-3 border-t border-[#111827]/[0.06] text-[13px]">
                    <div>
                      <span className="text-[#6b7487] text-[12px] block">Location</span>
                      <span className="font-medium text-[#111827]">{asset.location}</span>
                    </div>
                    <div>
                      <span className="text-[#6b7487] text-[12px] block">Category</span>
                      <span className="font-medium text-[#111827]">{asset.category}</span>
                    </div>
                    <div>
                      <span className="text-[#6b7487] text-[12px] block">Purchase date</span>
                      <span className="font-mono text-[12px] text-[#4b5565] tabular-nums">
                        {asset.purchaseDate}
                      </span>
                    </div>
                    <div>
                      <span className="text-[#6b7487] text-[12px] block">Status</span>
                      <span className="inline-flex items-center gap-1.5 font-medium text-[12px] text-[#111827]">
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            asset.status === 'Active' ? 'bg-[#16a34a]' : 'bg-[#dc2626]'
                          }`}
                        />
                        {asset.status}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <Modal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} title="Add asset">
        <form onSubmit={handleAddAsset} className="space-y-4">
          <div>
            <label className="block text-[13px] font-medium text-[#111827] mb-1">Asset name</label>
            <input
              required
              type="text"
              value={newAsset.name}
              onChange={(e) => setNewAsset({ ...newAsset, name: e.target.value })}
              className="w-full h-9 px-3 border border-[#111827]/[0.14] rounded-[8px] text-[14px] focus:border-[#111827] outline-none"
              placeholder="Dell Optiplex 7090"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-[13px] font-medium text-[#111827] mb-1">Category</label>
              <select
                value={newAsset.category}
                onChange={(e) => setNewAsset({ ...newAsset, category: e.target.value })}
                className="w-full h-9 px-3 border border-[#111827]/[0.14] rounded-[8px] text-[14px] bg-white focus:border-[#111827] outline-none"
              >
                <option>Computer</option>
                <option>Electronics</option>
                <option>Equipment</option>
                <option>Furniture</option>
                <option>Network</option>
                <option>Audio</option>
                <option>Other</option>
              </select>
            </div>
            <div>
              <label className="block text-[13px] font-medium text-[#111827] mb-1">Status</label>
              <select
                value={newAsset.status}
                onChange={(e) => setNewAsset({ ...newAsset, status: e.target.value })}
                className="w-full h-9 px-3 border border-[#111827]/[0.14] rounded-[8px] text-[14px] bg-white focus:border-[#111827] outline-none"
              >
                <option>Active</option>
                <option>Maintenance</option>
                <option>Retired</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-[13px] font-medium text-[#111827] mb-1">Location</label>
              <input
                required
                type="text"
                value={newAsset.location}
                onChange={(e) => setNewAsset({ ...newAsset, location: e.target.value })}
                className="w-full h-9 px-3 border border-[#111827]/[0.14] rounded-[8px] text-[14px] focus:border-[#111827] outline-none"
                placeholder="CSE Lab 1"
              />
            </div>
            <div>
              <label className="block text-[13px] font-medium text-[#111827] mb-1">Purchase date</label>
              <input
                type="date"
                value={newAsset.purchaseDate}
                onChange={(e) => setNewAsset({ ...newAsset, purchaseDate: e.target.value })}
                className="w-full h-9 px-3 border border-[#111827]/[0.14] rounded-[8px] text-[14px] font-mono tabular-nums focus:border-[#111827] outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-[13px] font-medium text-[#111827] mb-1">Asset photo</label>
            <input
              type="file"
              accept="image/*"
              onChange={handleAddAssetFileChange}
              className="w-full px-3 py-2 border border-[#111827]/[0.14] rounded-[8px] text-[13px] bg-white outline-none"
            />
            {uploading && <p className="text-[12px] text-[#111827] mt-1">Uploading image</p>}
            {newAsset.image && <p className="text-[12px] text-[#16a34a] mt-1">Image uploaded</p>}
          </div>

          <div className="pt-4 flex justify-end gap-2 border-t border-[#111827]/[0.08]">
            <button
              type="button"
              onClick={() => setIsModalOpen(false)}
              className="h-9 px-4 rounded-[8px] bg-[#eceff4] hover:bg-[#e2e6ee] text-[#111827] text-[13px] font-medium transition-colors duration-150 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="h-9 px-4 rounded-[8px] bg-[#111827] hover:bg-[#27272a] text-white text-[13px] font-medium transition-colors duration-150 cursor-pointer"
            >
              Add asset
            </button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={isViewModalOpen} onClose={() => setIsViewModalOpen(false)} title="Asset details">
        {selectedAsset && (
          <div className="space-y-5">
            {selectedAsset.image && (
              <div
                className="w-full h-44 rounded-[10px] overflow-hidden border border-[#111827]/[0.08] bg-cover bg-center"
                style={{ backgroundImage: `url(${selectedAsset.image})` }}
              />
            )}

            <div className="flex items-center gap-3.5">
              <div className="w-11 h-11 rounded-[10px] bg-[#eceff4] border border-[#111827]/[0.08] flex items-center justify-center shrink-0">
                {getIcon(selectedAsset.category)}
              </div>
              <div>
                <h3 className="text-[18px] font-medium text-[#111827]">{selectedAsset.name}</h3>
                <p className="text-[13px] text-[#6b7487] font-mono tabular-nums">{selectedAsset.id}</p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4 bg-[#f5f7fa] p-4 rounded-[10px] border border-[#111827]/[0.08] text-[13px]">
              <div>
                <p className="text-[12px] text-[#6b7487]">Location</p>
                <p className="font-medium text-[#111827] mt-0.5">{selectedAsset.location}</p>
              </div>
              <div>
                <p className="text-[12px] text-[#6b7487]">Category</p>
                <p className="font-medium text-[#111827] mt-0.5">{selectedAsset.category}</p>
              </div>
              <div>
                <p className="text-[12px] text-[#6b7487]">Purchase date</p>
                <p className="font-mono text-[#111827] tabular-nums mt-0.5">{selectedAsset.purchaseDate}</p>
              </div>
              <div>
                <p className="text-[12px] text-[#6b7487]">Status</p>
                <p className="font-medium text-[#111827] mt-0.5">{selectedAsset.status}</p>
              </div>
            </div>

            {isAdmin && (
              <div className="pt-4 border-t border-[#111827]/[0.08] space-y-1.5">
                <label className="block text-[13px] font-medium text-[#111827]">Update photo</label>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleEditAssetFileChange}
                  className="w-full px-3 py-2 border border-[#111827]/[0.14] rounded-[8px] text-[13px] bg-white outline-none"
                />
                {uploading && <p className="text-[12px] text-[#111827]">Uploading image</p>}
              </div>
            )}

            <div className="pt-4 flex justify-end border-t border-[#111827]/[0.08]">
              <button
                type="button"
                onClick={() => setIsViewModalOpen(false)}
                className="h-9 px-4 bg-[#eceff4] hover:bg-[#e2e6ee] text-[#111827] rounded-[8px] text-[13px] font-medium transition-colors duration-150 cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};

export default Assets;
