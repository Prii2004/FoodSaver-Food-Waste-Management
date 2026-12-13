package com.foodsaver;

import org.springframework.web.bind.annotation.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.Set;

@RestController
@RequestMapping("/api/waste")
@CrossOrigin(origins = "*")
public class FoodWasteController {

    private final JdbcTemplate jdbcTemplate;

    private static final Set<String> ALLOWED_UNITS =
        Set.of("g", "kg", "ml", "litre", "pieces");

    public FoodWasteController(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    private void validateWaste(FoodWaste waste) {
        if (waste.getFoodName() == null
                || waste.getFoodName().isBlank()
                || waste.getFoodName().length() > 100) {
            throw new ResponseStatusException(
                HttpStatus.BAD_REQUEST,
                "Food name is required and must be 100 characters or less");
        }

        if (!Double.isFinite(waste.getQuantity())
                || waste.getQuantity() <= 0) {
            throw new ResponseStatusException(
                HttpStatus.BAD_REQUEST,
                "Quantity must be greater than zero");
        }

        if (waste.getUnit() == null
                || !ALLOWED_UNITS.contains(
                    waste.getUnit().trim().toLowerCase())) {
            throw new ResponseStatusException(
                HttpStatus.BAD_REQUEST,
                "Unit must be g, kg, ml, litre, or pieces");
        }

        if (waste.getReason() == null
                || waste.getReason().isBlank()
                || waste.getReason().length() > 255) {
            throw new ResponseStatusException(
                HttpStatus.BAD_REQUEST,
                "Waste reason is required (maximum 255 characters)");
        }

        try {
            LocalDate.parse(waste.getWasteDate());
        } catch (Exception e) {
            throw new ResponseStatusException(
                HttpStatus.BAD_REQUEST,
                "Valid waste date is required (YYYY-MM-DD)");
        }

        if (waste.getFoodItemId() != null) {
            Integer count = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM food_items WHERE id = ?",
                Integer.class,
                waste.getFoodItemId());

            if (count == null || count == 0) {
                throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Food item ID does not exist");
            }
        }
    }

    @PostMapping
    public String addWaste(@RequestBody FoodWaste waste) {
        validateWaste(waste);

        jdbcTemplate.update(
            "INSERT INTO food_waste " +
            "(food_item_id, food_name, quantity, unit, reason, waste_date) " +
            "VALUES (?, ?, ?, ?, ?, ?)",
            waste.getFoodItemId(),
            waste.getFoodName().trim(),
            waste.getQuantity(),
            waste.getUnit().trim().toLowerCase(),
            waste.getReason().trim(),
            LocalDate.parse(waste.getWasteDate())
        );

        return "Food waste record added successfully!";
    }

    @GetMapping
    public List<Map<String, Object>> getAllWaste() {
        return jdbcTemplate.queryForList(
            "SELECT * FROM food_waste ORDER BY waste_date DESC, id DESC");
    }

    @GetMapping("/summary")
    public Map<String, Object> getWasteSummary() {
        Map<String, Object> summary = new java.util.LinkedHashMap<>();

        Integer totalRecords = jdbcTemplate.queryForObject(
            "SELECT COUNT(*) FROM food_waste", Integer.class);

        Double totalQuantity = jdbcTemplate.queryForObject(
            "SELECT COALESCE(SUM(quantity), 0) FROM food_waste",
            Double.class);

        summary.put("totalWasteRecords", totalRecords);
        summary.put("totalQuantityRecorded", totalQuantity);

        return summary;
    }

    @DeleteMapping("/{id}")
    public String deleteWaste(@PathVariable int id) {
        int rows = jdbcTemplate.update(
            "DELETE FROM food_waste WHERE id = ?", id);

        if (rows == 0) {
            throw new ResponseStatusException(
                HttpStatus.NOT_FOUND, "Waste record not found");
        }

        return "Food waste record deleted successfully!";
    }
}