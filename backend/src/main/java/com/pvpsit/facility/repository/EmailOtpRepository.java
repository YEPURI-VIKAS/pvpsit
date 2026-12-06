package com.pvpsit.facility.repository;

import com.pvpsit.facility.model.EmailOtp;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface EmailOtpRepository extends JpaRepository<EmailOtp, Long> {
    Optional<EmailOtp> findByChallengeId(String challengeId);
    List<EmailOtp> findByEmailAndPurposeAndUsedFalse(String email, String purpose);
}
