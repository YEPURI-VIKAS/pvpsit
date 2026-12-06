package com.pvpsit.facility.config;

import org.springframework.stereotype.Component;
import org.springframework.web.socket.CloseStatus;
import org.springframework.web.socket.TextMessage;
import org.springframework.web.socket.WebSocketSession;
import org.springframework.web.socket.handler.TextWebSocketHandler;

import java.io.IOException;
import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;

@Component
public class NotificationWebSocketHandler extends TextWebSocketHandler {

    private final List<WebSocketSession> sessions = new CopyOnWriteArrayList<>();

    @Override
    public void afterConnectionEstablished(WebSocketSession session) throws Exception {
        Object email = session.getAttributes().get("email");
        if (email == null) {
            session.close(CloseStatus.POLICY_VIOLATION);
            return;
        }
        sessions.add(session);
    }

    @Override
    public void afterConnectionClosed(WebSocketSession session, CloseStatus status) {
        sessions.remove(session);
    }

    public void broadcast(String message) {
        for (WebSocketSession session : sessions) {
            sendSafe(session, message);
        }
    }

    public void sendToRole(String targetRole, String message) {
        if (targetRole == null) return;
        for (WebSocketSession session : sessions) {
            Object sessionRole = session.getAttributes().get("role");
            if (sessionRole != null && targetRole.equalsIgnoreCase(sessionRole.toString())) {
                sendSafe(session, message);
            }
        }
    }

    public void sendToUser(String targetEmail, String message) {
        if (targetEmail == null) return;
        for (WebSocketSession session : sessions) {
            Object sessionEmail = session.getAttributes().get("email");
            if (sessionEmail != null && targetEmail.equalsIgnoreCase(sessionEmail.toString())) {
                sendSafe(session, message);
            }
        }
    }

    private void sendSafe(WebSocketSession session, String message) {
        if (session.isOpen()) {
            try {
                session.sendMessage(new TextMessage(message));
            } catch (IOException e) {
                sessions.remove(session);
            }
        } else {
            sessions.remove(session);
        }
    }
}
