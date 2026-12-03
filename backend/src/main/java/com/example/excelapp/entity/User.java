package com.example.excelapp.entity;

import com.example.excelapp.util.HashUtil;
import jakarta.persistence.*;
import lombok.*;

import jakarta.validation.constraints.Pattern;

import java.time.LocalDateTime;
import java.util.Objects;

@Entity
@Table(name = "users")
@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class User {

    @Id
    @Column(name = "hash_code")
    private String hashCode;

    @Column(name = "first_name_man")
    private String firstNameMan;

    @Column(name = "first_name_woman")
    private String firstNameWoman;

    @Column(name = "last_name")
    private String lastName;

    @Pattern(regexp = "^\\d{10}$", message = "מספר הטלפון חייב להכיל 10 ספרות")
    @Column(unique = true)
    private String phone;

    private String email;

    @Column(name = "event_type")
    private String eventType;

    private String city;

    private String street;

    @Column(name = "house_number")
    private String houseNumber;

    @Column(name = "created_at", nullable = false, updatable = false)
    private LocalDateTime createdAt;

    @Column(name = "column_preferences")
    private String columnPreferences;

    // הבחירות האחרונות של המשתמשת בחלון "הדפסת מדבקות" (JSON: כתב, גודל ועובי כתב,
    // גודל מדבקה, מדפסת וכו') - כמו columnPreferences לתצוגת הטבלה, כך שאחרי הפעם
    // הראשונה החלון נפתח אצלה תמיד עם ברירות המחדל שלה, בכל מחשב
    @Column(name = "label_print_settings", length = 1000)
    private String labelPrintSettings;

    // אותו דבר לחלון "הדפסת מעטפות" (כתב, גודל ועובי כתב, ריווח, מדפסת, גודל המעטפה,
    // הלשונית ומיקום השולח). עמודה נפרדת: לכל סוג הדפסה הבחירות שלו, וגם כי
    // ddl-auto=update לא מרחיב עמודה קיימת. nullable - כך שההוספה לטבלה קיימת מצליחה,
    // ומשתמשות קיימות פשוט מתחילות בלי ערך שמור. השולחים לא כאן (ר' envelopePrintSettings.js)
    @Column(name = "envelope_print_settings", length = 2000)
    private String envelopePrintSettings;

    // אותו דבר לחלון "הזמנות (ללא מעטפה)" (כתב, גודל ועובי כתב, ריווח, מדפסת, גודל ההזמנה,
    // הלשונית, החלק המתקפל פנימה, מיקום השולח וההיסטים). עמודה נפרדת מהמעטפות, כדי ששינוי
    // באחד לא ישנה את השני. nullable, כמו envelopePrintSettings, כך ש-ddl-auto=update מוסיף
    // אותה לטבלה קיימת. השולחים לא כאן - הם משותפים עם המעטפות (ר' senderStore.js)
    @Column(name = "invitation_print_settings", length = 2000)
    private String invitationPrintSettings;

    @PrePersist
    public void onCreate() {
        createdAt = LocalDateTime.now();
    }

    public String generateHashCode() {
        String data =
                Objects.toString(firstNameMan, "") +
                        Objects.toString(firstNameWoman, "") +
                        Objects.toString(lastName, "") +
                        Objects.toString(phone, "");
        return HashUtil.sha256Hex(data);
    }
}