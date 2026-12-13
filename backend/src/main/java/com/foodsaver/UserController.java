package com.foodsaver;

import jakarta.annotation.PostConstruct;
import jakarta.servlet.http.HttpSession;

import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.LinkedHashMap;
import java.util.Map;
import java.util.regex.Pattern;

@RestController
@RequestMapping("/api/auth")
@CrossOrigin(
    origins = "http://127.0.0.1:5500",
    allowCredentials = "true"
)
public class UserController {

    private final JdbcTemplate jdbcTemplate;

    private final BCryptPasswordEncoder passwordEncoder =
            new BCryptPasswordEncoder();

    public UserController(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    @PostConstruct
    public void createUserTable() {
        jdbcTemplate.execute(
            "CREATE TABLE IF NOT EXISTS users (" +
            "id INT AUTO_INCREMENT PRIMARY KEY, " +
            "name VARCHAR(100) NOT NULL, " +
            "email VARCHAR(150) NOT NULL UNIQUE, " +
            "password VARCHAR(255) NOT NULL, " +
            "created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP)"
        );
    }

    @PostMapping("/signup")
    public Map<String, Object> signup(@RequestBody User user) {

        if (user.getName() == null || user.getName().isBlank()
                || user.getName().trim().length() > 100) {
            throw new ResponseStatusException(
                HttpStatus.BAD_REQUEST, "Enter a valid name");
        }

        if (user.getEmail() == null ||
                !Pattern.matches(
                    "^[A-Za-z0-9+_.-]+@[A-Za-z0-9.-]+$",
                    user.getEmail().trim())) {
            throw new ResponseStatusException(
                HttpStatus.BAD_REQUEST, "Enter a valid email");
        }

        if (user.getPassword() == null ||
                user.getPassword().length() < 8) {
            throw new ResponseStatusException(
                HttpStatus.BAD_REQUEST,
                "Password must contain at least 8 characters");
        }

        String email = user.getEmail().trim().toLowerCase();

        Integer count = jdbcTemplate.queryForObject(
            "SELECT COUNT(*) FROM users WHERE email = ?",
            Integer.class, email);

        if (count != null && count > 0) {
            throw new ResponseStatusException(
                HttpStatus.CONFLICT, "Email is already registered");
        }

        String encryptedPassword =
                passwordEncoder.encode(user.getPassword());

        jdbcTemplate.update(
            "INSERT INTO users (name, email, password) VALUES (?, ?, ?)",
            user.getName().trim(), email, encryptedPassword);

        Map<String, Object> response = new LinkedHashMap<>();
        response.put("message", "Account created successfully!");

        return response;
    }

    @PostMapping("/login")
    public Map<String, Object> login(
            @RequestBody User user, HttpSession session) {

        if (user.getEmail() == null || user.getPassword() == null) {
            throw new ResponseStatusException(
                HttpStatus.BAD_REQUEST, "Email and password are required");
        }

        String email = user.getEmail().trim().toLowerCase();

        var users = jdbcTemplate.queryForList(
            "SELECT id, name, email, password FROM users WHERE email = ?",
            email);

        if (users.isEmpty()) {
            throw new ResponseStatusException(
                HttpStatus.UNAUTHORIZED, "Invalid email or password");
        }

        Map<String, Object> savedUser = users.get(0);
        String savedPassword = (String) savedUser.get("password");

        if (!passwordEncoder.matches(user.getPassword(), savedPassword)) {
            throw new ResponseStatusException(
                HttpStatus.UNAUTHORIZED, "Invalid email or password");
        }

        session.setAttribute(
            "userId", ((Number) savedUser.get("id")).intValue());
        session.setAttribute("userEmail", savedUser.get("email"));
        session.setAttribute("userName", savedUser.get("name"));

        Map<String, Object> response = new LinkedHashMap<>();
        response.put("message", "Login successful!");
        response.put("name", savedUser.get("name"));
        response.put("email", savedUser.get("email"));

        return response;
    }

    @GetMapping("/me")
    public Map<String, Object> currentUser(HttpSession session) {

        Integer userId = (Integer) session.getAttribute("userId");

        if (userId == null) {
            throw new ResponseStatusException(
                HttpStatus.UNAUTHORIZED, "Please login first");
        }

        Map<String, Object> response = new LinkedHashMap<>();
        response.put("id", userId);
        response.put("name", session.getAttribute("userName"));
        response.put("email", session.getAttribute("userEmail"));

        return response;
    }

    @PutMapping("/profile")
    public Map<String, Object> updateProfile(
            @RequestBody Map<String, String> request,
            HttpSession session) {

        Integer userId = (Integer) session.getAttribute("userId");

        if (userId == null) {
            throw new ResponseStatusException(
                HttpStatus.UNAUTHORIZED, "Please login first");
        }

        String name = request.get("name");
        String email = request.get("email");
        String currentPassword = request.get("currentPassword");

        if (currentPassword == null || currentPassword.isBlank()) {
            throw new ResponseStatusException(
                HttpStatus.BAD_REQUEST, "Current password is required");
        }

        if (name == null || name.isBlank() || name.trim().length() > 100) {
            throw new ResponseStatusException(
                HttpStatus.BAD_REQUEST, "Enter a valid name");
        }

        if (email == null ||
                !Pattern.matches(
                    "^[A-Za-z0-9+_.-]+@[A-Za-z0-9.-]+$",
                    email.trim())) {
            throw new ResponseStatusException(
                HttpStatus.BAD_REQUEST, "Enter a valid email");
        }

        String savedPassword = jdbcTemplate.queryForObject(
            "SELECT password FROM users WHERE id = ?",
            String.class, userId);

        if (!passwordEncoder.matches(currentPassword, savedPassword)) {
            throw new ResponseStatusException(
                HttpStatus.UNAUTHORIZED, "Current password is incorrect");
        }

        name = name.trim();
        email = email.trim().toLowerCase();

        Integer count = jdbcTemplate.queryForObject(
            "SELECT COUNT(*) FROM users WHERE email = ? AND id <> ?",
            Integer.class, email, userId);

        if (count != null && count > 0) {
            throw new ResponseStatusException(
                HttpStatus.CONFLICT, "Email is already registered");
        }

        jdbcTemplate.update(
            "UPDATE users SET name = ?, email = ? WHERE id = ?",
            name, email, userId);

        session.setAttribute("userName", name);
        session.setAttribute("userEmail", email);

        Map<String, Object> response = new LinkedHashMap<>();
        response.put("message", "Profile updated successfully!");
        response.put("name", name);
        response.put("email", email);

        return response;
    }

    @PostMapping("/logout")
    public Map<String, Object> logout(HttpSession session) {

        session.invalidate();

        Map<String, Object> response = new LinkedHashMap<>();
        response.put("message", "Logout successful!");

        return response;
    }
}