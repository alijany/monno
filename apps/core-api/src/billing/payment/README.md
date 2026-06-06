# Payment Service API Documentation

## Overview

The Payment Service provides a comprehensive payment processing system supporting multiple payment methods including online gateways (Jibit), manual payments (Card-to-Card, Bank Deposit), and mock payments for development.

## Table of Contents

- [Payment Methods](#payment-methods)
- [API Endpoints](#api-endpoints)
- [Payment Flow](#payment-flow)
- [Request/Response Examples](#requestresponse-examples)
- [Error Handling](#error-handling)
- [Configuration](#configuration)
- [Testing](#testing)

## Payment Methods

### Supported Payment Methods

| Method | Type | Description | Status |
|--------|------|-------------|---------|
| `jibit` | Gateway | Online payment gateway integration | ✅ Active |
| `card_to_card` | Manual | Card-to-card transfer with receipt upload | ✅ Active |
| `bank_deposit` | Manual | Bank deposit with receipt verification | ✅ Active |
| `mock` | Gateway | Development/testing payment simulation | 🧪 Development Only |

### Payment Types

- **Gateway**: Automated online payments with immediate verification
- **Manual**: Manual payments requiring receipt upload and admin verification

## API Endpoints

> **Note**: The PaymentController is currently commented out in the module. To use these endpoints, uncomment the PaymentController import in `payment.module.ts`.

### Base URL
```
/api/v1/payment
```

### Available Endpoints

#### 1. Get Available Payment Methods
```http
GET /payment/methods
```

**Response:**
```json
{
  "success": true,
  "data": [
    {
      "method": "jibit",
      "type": "gateway",
      "available": true
    },
    {
      "method": "card_to_card",
      "type": "manual",
      "available": true
    },
    {
      "method": "bank_deposit",
      "type": "manual",
      "available": true
    }
  ]
}
```

#### 2. Get Payment Instructions
```http
GET /payment/instructions/{method}
```

**Parameters:**
- `method`: Payment method (`jibit`, `card_to_card`, `bank_deposit`, `mock`)

**Response Example (Card-to-Card):**
```json
{
  "success": true,
  "data": {
    "method": "card_to_card",
    "instructions": "مراحل پرداخت کارت به کارت:\n1. مبلغ مورد نظر را به شماره کارت زیر واریز کنید\n2. عکس فیش واریزی یا اسکرین‌شات تراکنش را آپلود کنید\n3. منتظر تایید پرداخت توسط تیم ما باشید (حداکثر 24 ساعت)",
    "accountDetails": {
      "cardNumber": "1234-5678-9012-3456",
      "accountHolder": "مونو"
      "bankName": "بانک ملی"
    },
    "supportedFileTypes": [
      "image/jpeg",
      "image/png",
      "image/jpg",
      "application/pdf"
    ],
    "maxFileSize": 5242880,
    "additionalNotes": "لطفاً فیش واریزی را به صورت واضح و خوانا آپلود کنید."
  }
}
```

#### 3. Initiate Gateway Payment
```http
POST /payment/initiate
```

**Request Body:**
```json
{
  "method": "jibit",
  "amount": 50000,
  "clientReferenceNumber": "TXN_123456789",
  "description": "Payment for order #123",
  "payerMobileNumber": "+989123456789"
}
```

**Response:**
```json
{
  "success": true,
  "data": {
    "purchaseId": "jibit_purchase_id_123",
    "clientReferenceNumber": "TXN_123456789",
    "pspSwitchingUrl": "https://gateway.jibit.ir/redirect/purchase_id_123",
    "expiresAt": "2024-06-07T10:30:00Z"
  }
}
```

#### 4. Submit Payment Receipt (Manual Payments)
```http
POST /payment/receipt/submit
Content-Type: multipart/form-data
```

**Form Data:**
- `clientReferenceNumber`: string (required)
- `amount`: number (required, minimum 1000)
- `receiptFile`: file (required, max 5MB)
- `description`: string (optional)
- `paymentDate`: string (optional, ISO date)
- `referenceNumber`: string (optional)

**Response:**
```json
{
  "success": true,
  "data": {
    "receiptId": 123,
    "clientReferenceNumber": "TXN_123456789",
    "status": "pending",
    "submittedAt": "2024-06-07T09:00:00Z",
    "reviewRequiredBy": "2024-06-08T09:00:00Z"
  }
}
```

#### 5. Verify Payment Receipt (Admin Only)
```http
POST /payment/receipt/verify
Authorization: Bearer {admin_token}
```

**Request Body:**
```json
{
  "receiptId": 123,
  "status": "approved",
  "verifiedAmount": 50000,
  "notes": "Payment verified successfully"
}
```

**Response:**
```json
{
  "success": true,
  "data": {
    "receiptId": 123,
    "clientReferenceNumber": "TXN_123456789",
    "status": "approved",
    "verifiedAt": "2024-06-07T10:00:00Z",
    "verifiedBy": 1,
    "amount": 50000
  }
}
```

#### 6. Jibit Callback (Public)
```http
GET /payment/jibit-callback
```

**Query Parameters:**
- `orderId`: Jibit's purchase ID
- `status`: Payment status (`SUCCESSFUL`, `FAILED`)
- `refNum`: Reference number (optional)
- `clientReferenceNumber`: Internal transaction ID

This endpoint handles payment gateway callbacks and redirects users to the frontend with appropriate status.

## Payment Flow

### Gateway Payment Flow (Jibit)

1. **Initiate Payment**
   ```
   Client → POST /payment/initiate → Payment Service → Jibit Gateway
   ```

2. **User Redirection**
   ```
   Payment Service → Client (redirect URL) → User → Jibit Gateway
   ```

3. **Payment Processing**
   ```
   User → Jibit Gateway → Payment Processing
   ```

4. **Callback Handling**
   ```
   Jibit Gateway → GET /payment/jibit-callback → Payment Service → Frontend Redirect
   ```

5. **Verification**
   ```
   Payment Service → Jibit Verify API → Transaction Update
   ```

### Manual Payment Flow (Card-to-Card / Bank Deposit)

1. **Get Instructions**
   ```
   Client → GET /payment/instructions/{method} → Payment Service
   ```

2. **User Payment**
   ```
   User → Manual Transfer → Bank/Card System
   ```

3. **Receipt Upload**
   ```
   Client → POST /payment/receipt/submit → Payment Service → S3 Storage
   ```

4. **Admin Verification**
   ```
   Admin → POST /payment/receipt/verify → Payment Service → Transaction Update
   ```

## Request/Response Examples

### Error Response Format
```json
{
  "success": false,
  "message": "Error description",
  "statusCode": 400
}
```

### Common Error Scenarios

#### Payment Method Not Available
```json
{
  "success": false,
  "message": "Payment method jibit is not available",
  "statusCode": 400
}
```

#### Invalid File Upload
```json
{
  "success": false,
  "message": "Only JPEG, PNG, JPG, and PDF files are allowed",
  "statusCode": 400
}
```

#### Missing Receipt File
```json
{
  "success": false,
  "message": "Receipt file is required",
  "statusCode": 400
}
```

## Error Handling

### HTTP Status Codes

| Code | Description |
|------|-------------|
| 200 | Success |
| 400 | Bad Request (validation errors, invalid data) |
| 401 | Unauthorized (missing or invalid token) |
| 403 | Forbidden (insufficient permissions) |
| 404 | Not Found (resource not found) |
| 500 | Internal Server Error |

### Payment Status Codes

#### Gateway Payments
- `SUCCESSFUL`: Payment completed successfully
- `FAILED`: Payment failed or was cancelled
- `UNVERIFIABLE`: Payment status cannot be verified

#### Manual Payments
- `pending`: Receipt submitted, waiting for verification
- `approved`: Payment verified and approved
- `rejected`: Payment rejected by admin
- `requires_review`: Needs additional review

## Configuration

### Environment Variables

#### Jibit Gateway
```env
JIBIT_BASE_URL=https://api.jibit.ir
JIBIT_USERNAME=your_username
JIBIT_PASSWORD=your_password
JIBIT_CALLBACK_URL=https://your-domain.com/api/v1/payment/jibit-callback
JIBIT_FRONTEND_CALLBACK_URL=https://your-frontend.com/payment/callback
```

#### Card-to-Card
```env
CARD_TO_CARD_NUMBER=1234567890123456
CARD_TO_CARD_HOLDER=Company Name
CARD_TO_CARD_BANK=Bank Name
```

#### Bank Deposit
```env
BANK_DEPOSIT_ACCOUNT=1234567890
BANK_DEPOSIT_IBAN=IR123456789012345678901234
BANK_DEPOSIT_HOLDER=Company Name
BANK_DEPOSIT_BANK=Bank Name
```

### File Upload Limits
- **Maximum File Size**: 5MB
- **Supported Types**: JPEG, PNG, JPG, PDF
- **Storage**: S3-compatible storage

## Testing

### Development Mock Payment

For development, use the mock payment method:

```http
POST /payment/initiate
{
  "method": "mock",
  "amount": 10000,
  "clientReferenceNumber": "TEST_123",
  "description": "Test payment"
}
```

The mock gateway provides a simulation interface at:
```
GET /dev/mock-payment?purchaseId={id}&clientRef={ref}&amount={amount}
```

### Manual Testing Checklist

#### Gateway Payments
- [ ] Initiate payment with valid data
- [ ] Handle payment success callback
- [ ] Handle payment failure callback
- [ ] Verify payment verification process
- [ ] Test expired payment handling

#### Manual Payments
- [ ] Get payment instructions
- [ ] Upload valid receipt file
- [ ] Test file type validation
- [ ] Test file size limits
- [ ] Admin verification process
- [ ] Rejection with reason

## Security Considerations

1. **File Upload Security**
   - File type validation
   - File size limits
   - Virus scanning (recommended)
   - Secure storage with signed URLs

2. **Payment Verification**
   - Double verification for gateway payments
   - Admin-only manual verification
   - Audit trail for all payment actions

3. **Data Protection**
   - Sensitive payment data encryption
   - PCI DSS compliance considerations
   - Secure callback URL validation

## Support

For technical support or questions about the Payment Service:

1. Check the error logs in the application
2. Verify environment configuration
3. Test with mock payment method first
4. Contact the development team

## Changelog

### Version 2.0 (Current)
- Refactored architecture with provider pattern
- Added support for multiple payment methods
- Improved error handling and logging
- Added comprehensive receipt management
- Enhanced security features
