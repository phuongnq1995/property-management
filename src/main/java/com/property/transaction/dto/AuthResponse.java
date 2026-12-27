package com.property.transaction.dto;

import lombok.Data;

@Data
public class AuthResponse {

    private String token;
    private Long id;
    private String email;
    private String fullName;
    private String role;
}