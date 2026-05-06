# API Documentation

## Base URL
```
http://localhost:5000/api
```

## Authentication

All protected endpoints require a Bearer token in the Authorization header:
```
Authorization: Bearer <your_jwt_token>
```

---

## Authentication Endpoints

### Register User
**POST** `/auth/register`

**Request Body:**
```json
{
  "name": "John Doe",
  "email": "john@example.com",
  "password": "SecurePass123",
  "recaptchaToken": "token_from_recaptcha"
}
```

**Response:** `201 Created`
```json
{
  "message": "User registered successfully",
  "token": "jwt_token_here",
  "user": {
    "id": 1,
    "name": "John Doe",
    "email": "john@example.com",
    "createdAt": "2024-03-10T10:00:00.000Z"
  }
}
```

**Validation Rules:**
- Name: 2-100 characters
- Email: Valid email format
- Password: Min 8 chars, must contain uppercase, lowercase, and number

---

### Login User
**POST** `/auth/login`

**Request Body:**
```json
{
  "email": "john@example.com",
  "password": "SecurePass123",
  "recaptchaToken": "token_from_recaptcha"
}
```

**Response:** `200 OK`
```json
{
  "message": "Login successful",
  "token": "jwt_token_here",
  "user": {
    "id": 1,
    "name": "John Doe",
    "email": "john@example.com",
    "createdAt": "2024-03-10T10:00:00.000Z"
  }
}
```

**Rate Limit:** 5 attempts per 10 minutes per IP

---

## Transaction Endpoints

### Get All Transactions
**GET** `/transactions`
🔒 **Protected**

**Query Parameters:**
- `startDate` (optional): Filter from date (YYYY-MM-DD)
- `endDate` (optional): Filter to date (YYYY-MM-DD)
- `type` (optional): Filter by type (income/expense)
- `category` (optional): Filter by category

**Response:** `200 OK`
```json
{
  "transactions": [
    {
      "id": 1,
      "user_id": 1,
      "date": "2024-03-10",
      "category": "Groceries",
      "type": "expense",
      "amount": "150.50",
      "description": "Weekly shopping",
      "created_at": "2024-03-10T10:00:00.000Z"
    }
  ],
  "count": 1
}
```

---

### Create Transaction
**POST** `/transactions`
🔒 **Protected**

**Request Body:**
```json
{
  "date": "2024-03-10",
  "category": "Groceries",
  "type": "expense",
  "amount": 150.50,
  "description": "Weekly shopping"
}
```

**Response:** `201 Created`
```json
{
  "message": "Transaction created successfully",
  "transaction": {
    "id": 1,
    "user_id": 1,
    "date": "2024-03-10",
    "category": "Groceries",
    "type": "expense",
    "amount": "150.50",
    "description": "Weekly shopping",
    "created_at": "2024-03-10T10:00:00.000Z"
  }
}
```

**Validation:**
- date: ISO 8601 format required
- category: Max 100 characters
- type: Must be "income" or "expense"
- amount: Positive number
- description: Max 500 characters (optional)

---

### Upload CSV
**POST** `/transactions/upload`
🔒 **Protected**

**Content-Type:** `multipart/form-data`

**Form Data:**
- `file`: CSV file (max 5MB)

**CSV Format:**
```csv
date,category,type,amount,description
2024-03-10,Groceries,expense,150.50,Weekly shopping
```

**Response:** `200 OK`
```json
{
  "message": "Successfully uploaded 10 transactions",
  "inserted": 10,
  "total": 10,
  "errors": []
}
```

---

### Delete Transaction
**DELETE** `/transactions/:id`
🔒 **Protected**

**Response:** `200 OK`
```json
{
  "message": "Transaction deleted successfully",
  "transaction": { /* deleted transaction */ }
}
```

---

## Forecast Endpoints

### Generate Forecast
**GET** `/forecast`
🔒 **Protected**

**Query Parameters:**
- `days` (optional): Number of days to forecast (1-365, default: 30)

**Response:** `200 OK`
```json
{
  "success": true,
  "data": {
    "currentBalance": 5000.00,
    "forecasts": [
      {
        "date": "2024-03-11",
        "predictedBalance": 4950.25,
        "confidenceLevel": "high"
      }
    ],
    "avgDailyIncome": 166.67,
    "avgDailyExpenses": 120.50,
    "avgDailyChange": 46.17
  }
}
```

**Confidence Levels:**
- High: First 7 days
- Medium: Days 8-14
- Low: Beyond 14 days

---

### Get Stored Forecasts
**GET** `/forecast/stored`
🔒 **Protected**

**Response:** `200 OK`
```json
{
  "success": true,
  "forecasts": [
    {
      "forecast_date": "2024-03-11",
      "predicted_balance": "4950.25",
      "confidence_level": "high"
    }
  ]
}
```

---

### Get Financial Metrics
**GET** `/forecast/metrics`
🔒 **Protected**

**Response:** `200 OK`
```json
{
  "success": true,
  "metrics": {
    "currentBalance": 5000.00,
    "totalIncome": 10000.00,
    "totalExpenses": 5000.00,
    "riskLevel": "low"
  }
}
```

**Risk Levels:**
- Low: Balance > 6 months of expenses
- Medium: Balance 3-6 months of expenses
- High: Balance < 3 months of expenses

---

## AI Endpoints

### Generate AI Insights
**POST** `/ai/insights`
🔒 **Protected**

**Response:** `200 OK`
```json
{
  "success": true,
  "insights": [
    "Spending increased 18% this month",
    "Dining expenses unusually high",
    "Consider building emergency fund"
  ]
}
```

---

### Get Stored Insights
**GET** `/ai/insights`
🔒 **Protected**

**Response:** `200 OK`
```json
{
  "success": true,
  "insights": [
    {
      "insight_text": "Spending increased 18% this month",
      "insight_type": "ai_generated",
      "created_at": "2024-03-10T10:00:00.000Z"
    }
  ]
}
```

---

### Chat with AI
**POST** `/ai/chat`
🔒 **Protected**

**Request Body:**
```json
{
  "question": "Why did my expenses increase last month?"
}
```

**Response:** `200 OK`
```json
{
  "success": true,
  "answer": "Based on your transaction data, your expenses increased primarily due to higher spending in the Dining and Entertainment categories. You spent 25% more on dining out compared to the previous month."
}
```

---

## Error Responses

### 400 Bad Request
```json
{
  "error": "Validation error message",
  "errors": [
    {
      "field": "email",
      "message": "Must be a valid email address"
    }
  ]
}
```

### 401 Unauthorized
```json
{
  "error": "Access denied. No token provided."
}
```

### 404 Not Found
```json
{
  "error": "Resource not found"
}
```

### 429 Too Many Requests
```json
{
  "error": "Too many requests from this IP, please try again later."
}
```

### 500 Internal Server Error
```json
{
  "error": "Internal server error"
}
```

---

## Rate Limits

- **General API**: 100 requests per 15 minutes per IP
- **Auth endpoints**: 5 requests per 10 minutes per IP

---

## Testing with cURL

### Register
```bash
curl -X POST http://localhost:5000/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{
    "name": "John Doe",
    "email": "john@example.com",
    "password": "SecurePass123",
    "recaptchaToken": "dummy-token"
  }'
```

### Login
```bash
curl -X POST http://localhost:5000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{
    "email": "john@example.com",
    "password": "SecurePass123",
    "recaptchaToken": "dummy-token"
  }'
```

### Get Transactions
```bash
curl -X GET http://localhost:5000/api/transactions \
  -H "Authorization: Bearer YOUR_JWT_TOKEN"
```

### Create Transaction
```bash
curl -X POST http://localhost:5000/api/transactions \
  -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "date": "2024-03-10",
    "category": "Groceries",
    "type": "expense",
    "amount": 150.50,
    "description": "Weekly shopping"
  }'
```

### Get Forecast
```bash
curl -X GET "http://localhost:5000/api/forecast?days=30" \
  -H "Authorization: Bearer YOUR_JWT_TOKEN"
```

### Chat with AI
```bash
curl -X POST http://localhost:5000/api/ai/chat \
  -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "question": "What are my top spending categories?"
  }'
```

---

## Postman Collection

Import this collection into Postman for easy API testing:

1. Create a new collection named "Cash Flow Forecast"
2. Add environment variables:
   - `base_url`: http://localhost:5000/api
   - `token`: (will be set after login)
3. Import the endpoints listed above

Remember to set the `token` variable after successful login/registration!
