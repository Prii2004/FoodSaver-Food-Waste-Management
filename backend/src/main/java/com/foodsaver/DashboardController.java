package com.foodsaver;

import org.springframework.web.bind.annotation.*;
import org.springframework.jdbc.core.JdbcTemplate;

import java.util.LinkedHashMap;
import java.util.Map;

@RestController
@RequestMapping("/api/dashboard")
@CrossOrigin(origins = "*")
public class DashboardController {

    private final JdbcTemplate jdbcTemplate;

    public DashboardController(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    @GetMapping
    public Map<String, Object> getDashboard() {
        Map<String, Object> dashboard = new LinkedHashMap<>();

        Map<String, Object> foodSummary = jdbcTemplate.queryForMap(
            """
            SELECT
                COUNT(*) AS totalItems,
                COALESCE(SUM(CASE
                    WHEN DATEDIFF(expiry_date, CURDATE()) > 3
                    THEN 1 ELSE 0 END), 0) AS available,
                COALESCE(SUM(CASE
                    WHEN DATEDIFF(expiry_date, CURDATE()) BETWEEN 0 AND 3
                    THEN 1 ELSE 0 END), 0) AS nearExpiry,
                COALESCE(SUM(CASE
                    WHEN DATEDIFF(expiry_date, CURDATE()) < 0
                    THEN 1 ELSE 0 END), 0) AS expired
            FROM food_items
            """
        );

        Map<String, Object> wasteSummary = jdbcTemplate.queryForMap(
            """
            SELECT
                COUNT(*) AS totalWasteRecords,
                COALESCE(SUM(quantity), 0) AS totalQuantityRecorded
            FROM food_waste
            """
        );

        dashboard.put("foodSummary", foodSummary);
        dashboard.put("wasteSummary", wasteSummary);
        dashboard.put("expiryAlerts",
            jdbcTemplate.queryForList(
                """
                SELECT id, name, expiry_date, quantity, unit,
                       DATEDIFF(expiry_date, CURDATE()) AS daysLeft
                FROM food_items
                WHERE DATEDIFF(expiry_date, CURDATE()) BETWEEN -36500 AND 3
                ORDER BY expiry_date ASC
                """
            )
        );

        return dashboard;
    }
}