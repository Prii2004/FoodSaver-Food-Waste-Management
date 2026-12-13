
package com.foodsaver;

import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

@Service
public class InventoryContextService {

    private final JdbcTemplate jdbcTemplate;

    public InventoryContextService(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    public Map<String, Object> getUserContext(int userId) {

        Map<String, Object> context = new LinkedHashMap<>();

        List<Map<String, Object>> inventory = jdbcTemplate.queryForList(
            """
            SELECT id, name, category, purchase_date, expiry_date,
                   quantity, unit,
                   CASE
                       WHEN expiry_date < CURDATE() THEN 'EXPIRED'
                       WHEN expiry_date = CURDATE() THEN 'EXPIRES_TODAY'
                       WHEN expiry_date <= DATE_ADD(CURDATE(), INTERVAL 7 DAY)
                           THEN 'EXPIRING_WITHIN_7_DAYS'
                       ELSE 'NOT_EXPIRING_SOON'
                   END AS expiry_status
            FROM food_items
            WHERE user_id = ?
              AND quantity > 0
            ORDER BY expiry_date ASC
            """,
            userId
        );

        List<Map<String, Object>> usageHistory = jdbcTemplate.queryForList(
            """
            SELECT food_name, quantity_used, unit,
                   batch_expiry_date, used_at
            FROM food_usage_history
            WHERE user_id = ?
            ORDER BY used_at DESC
            LIMIT 50
            """,
            userId
        );

        context.put("currentDate", LocalDate.now().toString());
        context.put("inventory", inventory);
        context.put("recentUsageHistory", usageHistory);

        return context;
    }
}