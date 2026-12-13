package com.foodsaver;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class HomeController {

    private final JdbcTemplate jdbcTemplate;

    public HomeController(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    @GetMapping("/")
    public String home() {
        return "Welcome to FoodSaver Backend! Backend is running successfully.";
    }

    @GetMapping("/test-db")
    public String testDatabase() {
        try {
            String databaseName = jdbcTemplate.queryForObject(
                "SELECT DATABASE()", String.class
            );
            return "MySQL connected successfully! Database: " + databaseName;
        } catch (Exception e) {
            return "MySQL connection failed: " + e.getMessage();
        }
    }
}
