# Bazaar IITGN

A campus marketplace built for the IIT Gandhinagar community where students can buy, sell, and exchange items with other students.

The idea behind this project is to make it easier for students to find second-hand items such as books, electronics, hostel essentials, and other everyday products without relying on external marketplaces. Everything is designed around a campus environment, making transactions simpler and more trustworthy.

---

## Features

* User authentication
* Create, edit and delete listings
* Browse available products
* Search items
* Watchlist for saving interesting listings
* Live chat between buyers and sellers, with an inbox and unread counts
* Make, counter, accept, withdraw and cancel offers
* Alerts for offers, deals and price drops
* Items show as available, reserved or sold
* User reputation and reviews
* Report inappropriate listings
* Admin dashboard for moderation

---

## Tech Stack

### Frontend

* Next.js
* React
* Tailwind CSS
* Firebase
* JavaScript

### Backend

* Python
* FastAPI
* Google sign-in through Firebase, plus passwords (bcrypt) and signed login sessions (JWT)
* MongoDB
* Cloudinary (image storage)
* REST APIs

---

## Running Locally

You need Python 3.11, Node.js 20.9 or newer, and a MongoDB database.

### 1. Backend

```bash
cd backend
python -m venv venv
source venv/bin/activate        # Windows: venv\Scripts\activate
pip install -r requirements-dev.txt
cp .env.example .env            # Windows: copy .env.example .env
uvicorn main:app --reload
```

Fill in `.env` before starting the server. Then open http://localhost:8000/health. It shows `{"status":"ok"}` when the database is reachable.

`MONGO_URI`, `SESSION_SECRET` and `FIREBASE_PROJECT_ID` are required. The server will not start without them.

Use `MONGO_DB_NAME=bazaar_dev` for development, so that testing never changes the original data in `bazaar`.

### 2. Frontend

```bash
cd frontend
npm ci
cp .env.example .env.local      # Windows: copy .env.example .env.local
npm run dev
```

Fill in the Firebase values in `.env.local`, then open http://localhost:3000/home. Add `localhost` to the authorised domains in the Firebase console.

### 3. Tests

```bash
cd backend
python -m pytest
```

### Back up the database first

Install the [MongoDB Database Tools](https://www.mongodb.com/docs/database-tools/), then run this before any change to the data:

```bash
mongodump --uri="YOUR_MONGO_URI" --db=bazaar --gzip --archive=bazaar-backup.archive.gz
```

The backup contains personal data. Keep it private and never commit it.

To see a read-only summary of a database, set `MONGO_DB_NAME` to it in `.env` and run this from `backend/`:

```bash
python -m scripts.check_data
```

### Categories and pickup locations

Both lists are kept in two files: `backend/constants.py` and `frontend/lib/constants.js`. Change them together. A test fails if they differ.

### Logging in

* **First time:** continue with Google. This proves that the email address is yours.
* **Password:** set one from your profile, then use either method. Changing it signs out every other session.
* **Older accounts:** passwords set before this change are not accepted, because they were never tied to a confirmed email. Continue with Google once and set a new one. Listings, offers and chats are kept.
* **Who can join:** `@iitgn.ac.in` addresses, and the addresses in `ADMIN_EMAILS`.
* **Admins:** the addresses in `ADMIN_EMAILS` (separate them with commas), and anyone an admin promotes. Admin roles saved by older versions are ignored.

### Deployment settings

| Where | Settings |
|---|---|
| Backend | `MONGO_URI`, `MONGO_DB_NAME=bazaar`, `SESSION_SECRET`, `FIREBASE_PROJECT_ID`, `ADMIN_EMAILS`, `ALLOWED_ORIGINS` (the exact frontend address), the three `CLOUDINARY_` values, and `PYTHON_VERSION=3.11.9` |
| Frontend | Every variable in `frontend/.env.example`, using `https://` and `wss://` addresses |

Deploy the backend and frontend together. An older frontend cannot log in to this backend.

---

## Project Structure

```text
bazaar-iitgn/
│
├── frontend/
│   ├── app/
│   ├── components/
│   ├── public/
│   └── package.json
│
├── backend/
│   ├── routes/
│   ├── models/
│   ├── auth.py
│   ├── database.py
│   └── main.py
│
└── README.md
```




## What I Learned

* How frontend and backend communicate through REST APIs.
* Organizing a project with separate routes and models.
* Managing user authentication and protected endpoints.
* Designing features like chat, offers, and watchlists that work together.
* Structuring a larger full-stack application instead of a single-page project.

---

## Future Improvements


* Several photos for each item
* Search on the server, with sorting
* Email notifications
* Payment integration
* Mobile responsive improvements

---




## Note

This project was developed during a hackathon by a team of two members. It was a collaborative effort where we worked together on designing, implementing, and integrating the different components of the application within the limited hackathon timeline.

The project served as a great opportunity to gain hands-on experience in building a full-stack web application, collaborating in a team, and working with modern development tools and frameworks.
