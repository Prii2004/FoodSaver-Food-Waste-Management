package com.foodsaver;

public class FoodWaste {

    private int id;
    private Integer foodItemId;
    private String foodName;
    private double quantity;
    private String unit;
    private String reason;
    private String wasteDate;

    public FoodWaste() {
    }

    public int getId() {
        return id;
    }

    public void setId(int id) {
        this.id = id;
    }

    public Integer getFoodItemId() {
        return foodItemId;
    }

    public void setFoodItemId(Integer foodItemId) {
        this.foodItemId = foodItemId;
    }

    public String getFoodName() {
        return foodName;
    }

    public void setFoodName(String foodName) {
        this.foodName = foodName;
    }

    public double getQuantity() {
        return quantity;
    }

    public void setQuantity(double quantity) {
        this.quantity = quantity;
    }

    public String getUnit() {
        return unit;
    }

    public void setUnit(String unit) {
        this.unit = unit;
    }

    public String getReason() {
        return reason;
    }

    public void setReason(String reason) {
        this.reason = reason;
    }

    public String getWasteDate() {
        return wasteDate;
    }

    public void setWasteDate(String wasteDate) {
        this.wasteDate = wasteDate;
    }
}