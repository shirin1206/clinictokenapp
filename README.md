# Smart Clinic Token System
Responsive React patient portal + receptionist dashboard, Express API, PostgreSQL/Prisma, Socket.IO and official Meta WhatsApp Cloud API.

## Run locally
1. Install Node.js 20+ and PostgreSQL.
2. Create a PostgreSQL database named `smart_clinic`.
3. In `server`: copy `.env.example` to `.env`, configure DATABASE_URL and JWT_SECRET, then run `npm install`, `npx prisma generate`, `npx prisma migrate dev --name init`, `npm run seed`, `npm run dev`.
4. In `client`: run `npm install`, `npm run dev`.
5. Open http://localhost:5173.

Demo receptionist: admin@clinic.local / ChangeMe123! (change immediately).

## WhatsApp
Set WHATSAPP_TOKEN, WHATSAPP_PHONE_NUMBER_ID, RECEPTIONIST_WHATSAPP, WHATSAPP_TEMPLATE_NAME and WHATSAPP_TEMPLATE_LANGUAGE in server/.env. Create/approve a Meta WhatsApp template with six body parameters in this order: patient name, patient phone, token, doctor, appointment date, booking time. The server sends through the official Graph API. Missing credentials or API errors are recorded as FAILED; the appointment is still retained. Never put secrets in the frontend.

## Before production
Use HTTPS, strong secrets, exact CORS origin, backups, rate limiting/WAF, monitoring, webhook-based delivery status updates, role-based access review and applicable privacy/legal review. This starter is a functional foundation, not a compliance certification.
