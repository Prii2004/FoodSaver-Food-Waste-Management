
package com.foodsaver;

import jakarta.servlet.http.HttpSession;
import org.springframework.web.bind.annotation.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Map;
import java.util.LinkedHashMap;
import java.util.Set;
import java.util.ArrayList;

@RestController
@RequestMapping("/api/food")
@CrossOrigin(origins = "http://127.0.0.1:5500", allowCredentials = "true")
public class FoodItemController {

    private final JdbcTemplate jdbcTemplate;

    private static final Set<String> ALLOWED_UNITS =
        Set.of("g", "kg", "ml", "litre", "piece", "pieces",
               "packet", "packets");

    public FoodItemController(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    private int getUserId(HttpSession session) {
        Object userId = session.getAttribute("userId");

        if (userId == null) {
            throw new ResponseStatusException(
                HttpStatus.UNAUTHORIZED, "Please login first");
        }

        return ((Number) userId).intValue();
    }

    private void validateFood(FoodItem food) {
        if (food.getName() == null || food.getName().isBlank()
                || food.getName().trim().length() > 100) {
            throw new ResponseStatusException(
                HttpStatus.BAD_REQUEST, "Enter a valid food name");
        }

        if (food.getCategory() == null || food.getCategory().isBlank()) {
            throw new ResponseStatusException(
                HttpStatus.BAD_REQUEST, "Food category is required");
        }

        if (!Double.isFinite(food.getQuantity()) || food.getQuantity() <= 0) {
            throw new ResponseStatusException(
                HttpStatus.BAD_REQUEST, "Quantity must be greater than zero");
        }

        String unit = normalizeUnit(food.getUnit());

        if (!ALLOWED_UNITS.contains(unit)) {
            throw new ResponseStatusException(
                HttpStatus.BAD_REQUEST, "Invalid quantity unit");
        }

        try {
            LocalDate purchase = LocalDate.parse(food.getPurchaseDate());
            LocalDate expiry = LocalDate.parse(food.getExpiryDate());

            if (expiry.isBefore(purchase)) {
                throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Expiry date cannot be before purchase date");
            }
        } catch (ResponseStatusException e) {
            throw e;
        } catch (Exception e) {
            throw new ResponseStatusException(
                HttpStatus.BAD_REQUEST, "Enter valid purchase and expiry dates");
        }
    }

    private String normalizeUnit(String unit) {
        if (unit == null) return "";

        String value = unit.trim().toLowerCase();

        if (value.equals("l")) return "litre";

        return value;
    }

    private List<Map<String, Object>> getItems(
            String sql, Object... args) {

        List<Map<String, Object>> items =
            jdbcTemplate.queryForList(sql, args);

        for (Map<String, Object> item : items) {
            Object expiryValue = item.get("expiry_date");
            LocalDate expiry;

            if (expiryValue instanceof java.sql.Date) {
                expiry = ((java.sql.Date) expiryValue).toLocalDate();
            } else {
                expiry = LocalDate.parse(expiryValue.toString());
            }

            item.put("expiry_date", expiry.toString());

            Object purchaseValue = item.get("purchase_date");

            if (purchaseValue instanceof java.sql.Date) {
                item.put("purchase_date",
                    ((java.sql.Date) purchaseValue).toLocalDate().toString());
            }

            long daysLeft =
                ChronoUnit.DAYS.between(LocalDate.now(), expiry);

            String status;

            if (daysLeft < 0) {
                status = "Expired";
            } else if (daysLeft <= 3) {
                status = "Near Expiry";
            } else {
                status = "Available";
            }

            item.put("daysLeft", daysLeft);
            item.put("status", status);
        }

        return items;
    }

    @PostMapping
@Transactional
public String addFood(
        @RequestBody FoodItem food,
        HttpSession session) {

    int userId = getUserId(session);
    validateFood(food);

    String name = food.getName().trim();
    String unit = normalizeUnit(food.getUnit());

    LocalDate purchase = LocalDate.parse(food.getPurchaseDate());
    LocalDate expiry = LocalDate.parse(food.getExpiryDate());

    List<Map<String, Object>> existing = jdbcTemplate.queryForList(
        "SELECT id FROM food_items " +
        "WHERE user_id = ? " +
        "AND LOWER(TRIM(name)) = LOWER(?) " +
        "AND quantity > 0 " +
        "AND expiry_date >= CURDATE() " +
        "LIMIT 1",
        userId, name
    );

    if (!existing.isEmpty()) {
        throw new ResponseStatusException(
            HttpStatus.CONFLICT,
            name + " already exists in your inventory. Use the existing stock."
        );
    }

    jdbcTemplate.update(
        "INSERT INTO food_items " +
        "(name, category, purchase_date, expiry_date, quantity, unit, user_id) " +
        "VALUES (?, ?, ?, ?, ?, ?, ?)",
        name, food.getCategory().trim(), purchase, expiry,
        food.getQuantity(), unit, userId
    );

    return "Food item added successfully!";
}

    @GetMapping
    public List<Map<String, Object>> getFoodItems(HttpSession session) {
        int userId = getUserId(session);

        return getItems(
            "SELECT * FROM food_items WHERE user_id = ? ORDER BY id DESC",
            userId
        );
    }

    @GetMapping("/search")
    public List<Map<String, Object>> searchFood(
            @RequestParam String name,
            HttpSession session) {

        int userId = getUserId(session);

        return getItems(
            "SELECT * FROM food_items WHERE user_id = ? " +
            "AND name LIKE ? ORDER BY id DESC",
            userId, "%" + name.trim() + "%"
        );
    }

    @GetMapping("/status/{status}")
    public List<Map<String, Object>> filterByStatus(
            @PathVariable String status,
            HttpSession session) {

        int userId = getUserId(session);

        if (!status.equalsIgnoreCase("Available")
                && !status.equalsIgnoreCase("Near Expiry")
                && !status.equalsIgnoreCase("Expired")) {
            throw new ResponseStatusException(
                HttpStatus.BAD_REQUEST, "Invalid status");
        }

        List<Map<String, Object>> items = getItems(
            "SELECT * FROM food_items WHERE user_id = ? ORDER BY id DESC",
            userId
        );

        return items.stream()
            .filter(item -> status.equalsIgnoreCase(
                (String) item.get("status")))
            .toList();
    }

    @GetMapping("/summary")
    public Map<String, Object> getSummary(HttpSession session) {
        int userId = getUserId(session);

        List<Map<String, Object>> items = getItems(
            "SELECT * FROM food_items WHERE user_id = ?",
            userId
        );

        long available = items.stream()
            .filter(i -> "Available".equals(i.get("status"))).count();

        long nearExpiry = items.stream()
            .filter(i -> "Near Expiry".equals(i.get("status"))).count();

        long expired = items.stream()
            .filter(i -> "Expired".equals(i.get("status"))).count();

        Map<String, Object> summary = new LinkedHashMap<>();
        summary.put("totalItems", items.size());
        summary.put("available", available);
        summary.put("nearExpiry", nearExpiry);
        summary.put("expired", expired);

        return summary;
    }

    @GetMapping("/notifications")
    public List<Map<String, Object>> getExpiryNotifications(
            HttpSession session) {

        int userId = getUserId(session);

        List<Map<String, Object>> items = getItems(
            "SELECT * FROM food_items WHERE user_id = ? ORDER BY expiry_date ASC",
            userId
        );

        List<Map<String, Object>> alerts = new ArrayList<>();

        for (Map<String, Object> item : items) {
            String status = (String) item.get("status");

            if ("Near Expiry".equals(status) || "Expired".equals(status)) {
                Map<String, Object> alert = new LinkedHashMap<>(item);

                if ("Expired".equals(status)) {
                    alert.put("alertMessage",
                        "This food item has expired. Do not consume it.");
                } else {
                    long daysLeft =
                        ((Number) item.get("daysLeft")).longValue();

                    alert.put("alertMessage",
                        daysLeft == 0
                            ? "This food item expires today!"
                            : "This food item expires in " + daysLeft + " day(s).");
                }

                alerts.add(alert);
            }
        }

        return alerts;
    }

    @PostMapping("/{id}/add-stock")
    public String addStock(
            @PathVariable int id,
            @RequestBody Map<String, Double> body,
            HttpSession session) {

        int userId = getUserId(session);
        Double quantity = body.get("quantity");

        if (quantity == null || !Double.isFinite(quantity) || quantity <= 0) {
            throw new ResponseStatusException(
                HttpStatus.BAD_REQUEST, "Enter a valid quantity");
        }

        int rows = jdbcTemplate.update(
            "UPDATE food_items SET quantity = quantity + ? " +
            "WHERE id = ? AND user_id = ?",
            quantity, id, userId
        );

        if (rows == 0) {
            throw new ResponseStatusException(
                HttpStatus.NOT_FOUND, "Food batch not found");
        }

        return "Stock added successfully!";
    }

    @PostMapping("/{id}/reduce-stock")
    @Transactional
    public String reduceStock(
            @PathVariable int id,
            @RequestBody Map<String, Double> body,
            HttpSession session) {

        int userId = getUserId(session);
        Double quantity = body.get("quantity");

        if (quantity == null || !Double.isFinite(quantity) || quantity <= 0) {
            throw new ResponseStatusException(
                HttpStatus.BAD_REQUEST, "Enter a valid quantity");
        }

        int rows = jdbcTemplate.update(
            "UPDATE food_items SET quantity = quantity - ? " +
            "WHERE id = ? AND user_id = ? AND quantity >= ?",
            quantity, id, userId, quantity
        );

        if (rows == 0) {
            throw new ResponseStatusException(
                HttpStatus.BAD_REQUEST,
                "Batch not found or reduction exceeds available batch quantity");
        }

        return "Stock reduced successfully!";
    }

    @PutMapping("/{id}")
    public String updateFood(
            @PathVariable int id,
            @RequestBody FoodItem food,
            HttpSession session) {

        int userId = getUserId(session);
        validateFood(food);

        int rows = jdbcTemplate.update(
            "UPDATE food_items SET name = ?, category = ?, " +
            "purchase_date = ?, expiry_date = ?, quantity = ?, unit = ? " +
            "WHERE id = ? AND user_id = ?",
            food.getName().trim(),
            food.getCategory().trim(),
            LocalDate.parse(food.getPurchaseDate()),
            LocalDate.parse(food.getExpiryDate()),
            food.getQuantity(),
            normalizeUnit(food.getUnit()),
            id, userId
        );

        return rows > 0
            ? "Food item updated successfully!"
            : "Food item not found!";
    }

    @DeleteMapping("/{id}")
    public String deleteFood(
            @PathVariable int id,
            HttpSession session) {

        int userId = getUserId(session);

        int rows = jdbcTemplate.update(
            "DELETE FROM food_items WHERE id = ? AND user_id = ?",
            id, userId
        );

        return rows > 0 ? "Food item deleted!" : "Food item not found!";
    }
}