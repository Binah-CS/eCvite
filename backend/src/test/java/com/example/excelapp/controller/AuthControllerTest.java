package com.example.excelapp.controller;

import com.example.excelapp.entity.User;
import com.example.excelapp.repository.UserRepository;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
class AuthControllerTest {

    @Autowired
    private MockMvc mockMvc;
    @Autowired
    private ObjectMapper objectMapper;
    @Autowired
    private UserRepository userRepository;

    private User buildValidUser(String phone) {
        return User.builder()
                .firstNameMan("יוסי")
                .lastName("כהן")
                .phone(phone)
                .build();
    }

    // ---------- POST /api/auth/register ----------

    @Test
    void register_newPhone_createsUserWithGeneratedHashCode() throws Exception {
        User user = buildValidUser("0501234567");

        String response = mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsBytes(user)))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString(java.nio.charset.StandardCharsets.UTF_8);

        User created = objectMapper.readValue(response, User.class);
        assertThat(created.getHashCode()).isNotBlank();
        assertThat(userRepository.findByPhone("0501234567")).isNotNull();
    }

    @Test
    void register_phoneAlreadyRegistered_returns400_doesNotCreateDuplicate() throws Exception {
        User first = buildValidUser("0502222222");
        mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsBytes(first)))
                .andExpect(status().isOk());

        User second = buildValidUser("0502222222");
        second.setFirstNameMan("מישהו אחר");
        mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsBytes(second)))
                .andExpect(status().isBadRequest());

        assertThat(userRepository.findAll()).hasSize(1);
    }

    @Test
    void register_invalidPhoneFormat_rejectedByValidation() throws Exception {
        // @Pattern על phone ב-User.java דורש בדיוק 10 ספרות
        User user = buildValidUser("123");

        mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsBytes(user)))
                .andExpect(status().isBadRequest());
    }

    // ---------- POST /api/auth/login ----------

    @Test
    void login_matchingNameAndPhone_returnsUser() throws Exception {
        User user = buildValidUser("0503333333");
        mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsBytes(user)))
                .andExpect(status().isOk());

        mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsBytes(Map.of("name", "יוסי", "phone", "0503333333"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.phone").value("0503333333"));
    }

    @Test
    void login_unknownPhone_returns404() throws Exception {
        mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsBytes(Map.of("name", "מישהי", "phone", "0599999999"))))
                .andExpect(status().isNotFound());
    }

    @Test
    void login_missingNameOrPhone_returns400() throws Exception {
        mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsBytes(Map.of("name", "יוסי"))))
                .andExpect(status().isBadRequest());
    }

    // ---------- PUT /api/auth/column-preferences ----------

    @Test
    void updateColumnPreferences_knownUser_savesAndReturnsUpdatedValue() throws Exception {
        User user = buildValidUser("0504444444");
        mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsBytes(user)))
                .andExpect(status().isOk());

        mockMvc.perform(put("/api/auth/column-preferences")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsBytes(Map.of(
                                "phone", "0504444444",
                                "columnPreferences", "{\"city\":{\"show\":false}}"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.columnPreferences").value("{\"city\":{\"show\":false}}"));

        assertThat(userRepository.findByPhone("0504444444").getColumnPreferences())
                .isEqualTo("{\"city\":{\"show\":false}}");
    }

    // ---------- PUT /api/auth/label-print-settings ----------

    @Test
    void updateLabelPrintSettings_savesPerUser_withoutTouchingOtherUsers() throws Exception {
        mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsBytes(buildValidUser("0505151515"))))
                .andExpect(status().isOk());
        mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsBytes(buildValidUser("0505252525"))))
                .andExpect(status().isOk());

        String settings = "{\"fontWeight\":\"bold\",\"fontScale\":110}";
        mockMvc.perform(put("/api/auth/label-print-settings")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsBytes(Map.of(
                                "phone", "0505151515", "labelPrintSettings", settings))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.labelPrintSettings").value(settings));

        assertThat(userRepository.findByPhone("0505151515").getLabelPrintSettings()).isEqualTo(settings);
        assertThat(userRepository.findByPhone("0505252525").getLabelPrintSettings()).isNull();
    }

    @Test
    void updateLabelPrintSettings_tooLong_returns400() throws Exception {
        mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsBytes(buildValidUser("0505353535"))))
                .andExpect(status().isOk());

        mockMvc.perform(put("/api/auth/label-print-settings")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsBytes(Map.of(
                                "phone", "0505353535", "labelPrintSettings", "x".repeat(1001)))))
                .andExpect(status().isBadRequest());

        assertThat(userRepository.findByPhone("0505353535").getLabelPrintSettings()).isNull();
    }

    @Test
    void updateLabelPrintSettings_unknownPhone_returns404() throws Exception {
        mockMvc.perform(put("/api/auth/label-print-settings")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsBytes(Map.of(
                                "phone", "0590000003", "labelPrintSettings", "{}"))))
                .andExpect(status().isNotFound());
    }

    // ---------- PUT /api/auth/envelope-print-settings ----------

    @Test
    void updateEnvelopePrintSettings_savesPerUser_withoutTouchingLabelSettings() throws Exception {
        mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsBytes(buildValidUser("0505454545"))))
                .andExpect(status().isOk());
        mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsBytes(buildValidUser("0505555556"))))
                .andExpect(status().isOk());

        String labelSettings = "{\"fontScale\":100}";
        mockMvc.perform(put("/api/auth/label-print-settings")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsBytes(Map.of(
                                "phone", "0505454545", "labelPrintSettings", labelSettings))))
                .andExpect(status().isOk());

        String settings = "{\"fontScale\":130,\"envelope\":{\"sizeId\":\"c6\"}}";
        mockMvc.perform(put("/api/auth/envelope-print-settings")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsBytes(Map.of(
                                "phone", "0505454545", "envelopePrintSettings", settings))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.envelopePrintSettings").value(settings))
                .andExpect(jsonPath("$.labelPrintSettings").value(labelSettings));

        assertThat(userRepository.findByPhone("0505454545").getEnvelopePrintSettings()).isEqualTo(settings);
        assertThat(userRepository.findByPhone("0505454545").getLabelPrintSettings()).isEqualTo(labelSettings);
        assertThat(userRepository.findByPhone("0505555556").getEnvelopePrintSettings()).isNull();
    }

    @Test
    void updateEnvelopePrintSettings_upTo2000_ok_longer_returns400() throws Exception {
        mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsBytes(buildValidUser("0505656565"))))
                .andExpect(status().isOk());

        mockMvc.perform(put("/api/auth/envelope-print-settings")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsBytes(Map.of(
                                "phone", "0505656565", "envelopePrintSettings", "x".repeat(2000)))))
                .andExpect(status().isOk());

        mockMvc.perform(put("/api/auth/envelope-print-settings")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsBytes(Map.of(
                                "phone", "0505656565", "envelopePrintSettings", "y".repeat(2001)))))
                .andExpect(status().isBadRequest());

        assertThat(userRepository.findByPhone("0505656565").getEnvelopePrintSettings()).isEqualTo("x".repeat(2000));
    }

    @Test
    void updateEnvelopePrintSettings_unknownPhone_returns404() throws Exception {
        mockMvc.perform(put("/api/auth/envelope-print-settings")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsBytes(Map.of(
                                "phone", "0590000004", "envelopePrintSettings", "{}"))))
                .andExpect(status().isNotFound());
    }

    // ---------- PUT /api/auth/invitation-print-settings ----------

    @Test
    void updateInvitationPrintSettings_savesPerUser_withoutTouchingEnvelopeOrLabelSettings() throws Exception {
        mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsBytes(buildValidUser("0505757575"))))
                .andExpect(status().isOk());
        mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsBytes(buildValidUser("0505858585"))))
                .andExpect(status().isOk());

        String labelSettings = "{\"fontScale\":100}";
        mockMvc.perform(put("/api/auth/label-print-settings")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsBytes(Map.of(
                                "phone", "0505757575", "labelPrintSettings", labelSettings))))
                .andExpect(status().isOk());
        String envelopeSettings = "{\"fontScale\":130,\"envelope\":{\"sizeId\":\"c6\"}}";
        mockMvc.perform(put("/api/auth/envelope-print-settings")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsBytes(Map.of(
                                "phone", "0505757575", "envelopePrintSettings", envelopeSettings))))
                .andExpect(status().isOk());

        String settings = "{\"fontScale\":110,\"invitation\":{\"sizeId\":\"regular\",\"flapDepthMm\":40}}";
        mockMvc.perform(put("/api/auth/invitation-print-settings")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsBytes(Map.of(
                                "phone", "0505757575", "invitationPrintSettings", settings))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.invitationPrintSettings").value(settings))
                .andExpect(jsonPath("$.envelopePrintSettings").value(envelopeSettings))
                .andExpect(jsonPath("$.labelPrintSettings").value(labelSettings));

        User saved = userRepository.findByPhone("0505757575");
        assertThat(saved.getInvitationPrintSettings()).isEqualTo(settings);
        assertThat(saved.getEnvelopePrintSettings()).isEqualTo(envelopeSettings);
        assertThat(saved.getLabelPrintSettings()).isEqualTo(labelSettings);
        assertThat(userRepository.findByPhone("0505858585").getInvitationPrintSettings()).isNull();
    }

    @Test
    void updateInvitationPrintSettings_upTo2000_ok_longer_returns400() throws Exception {
        mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsBytes(buildValidUser("0505959595"))))
                .andExpect(status().isOk());

        mockMvc.perform(put("/api/auth/invitation-print-settings")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsBytes(Map.of(
                                "phone", "0505959595", "invitationPrintSettings", "x".repeat(2000)))))
                .andExpect(status().isOk());

        mockMvc.perform(put("/api/auth/invitation-print-settings")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsBytes(Map.of(
                                "phone", "0505959595", "invitationPrintSettings", "y".repeat(2001)))))
                .andExpect(status().isBadRequest());

        assertThat(userRepository.findByPhone("0505959595").getInvitationPrintSettings()).isEqualTo("x".repeat(2000));
    }

    @Test
    void updateInvitationPrintSettings_unknownPhone_returns404() throws Exception {
        mockMvc.perform(put("/api/auth/invitation-print-settings")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsBytes(Map.of(
                                "phone", "0590000005", "invitationPrintSettings", "{}"))))
                .andExpect(status().isNotFound());
    }

    @Test
    void updateColumnPreferences_unknownPhone_returns404() throws Exception {
        mockMvc.perform(put("/api/auth/column-preferences")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsBytes(Map.of(
                                "phone", "0590000002", "columnPreferences", "{}"))))
                .andExpect(status().isNotFound());
    }
}
