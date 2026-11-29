# Watch Heaven

Watch Heaven is a watch storefront and staff dashboard built with React, Vite, Tailwind CSS, and Express. Firebase Authentication handles sign-in. Cloud Firestore stores products, categories, orders, and Paymob checkout sessions.

## Features

- Browse, search, filter, and sort watches. The cart is saved in the browser.
- Sign in to place a Cash on Delivery order or start a Paymob card checkout.
- Track orders and see fulfillment and payment statuses in the customer order history.
- Manage products, prices, stock, and categories. Staff can archive and restore products.
- View product and order totals and the **Orders by status** pie chart in the admin dashboard. The chart counts all orders, including those beyond the first page of the order list.
- Move orders through Pending, Processing, Shipped, and Delivered.

## Run locally with Firebase

Use Node.js 22 or newer, a Firebase project with Cloud Firestore and Email/Password sign-in enabled, and the Google Cloud CLI for server credentials. Run these commands from the folder containing `package.json`. The examples use PowerShell on Windows. On macOS or Linux, use `npm` and `npx` in place of `npm.cmd` and `npx.cmd`.

1. Install dependencies and copy the environment template if you are setting up the project for the first time.

   ```powershell
   npm.cmd ci
   if (!(Test-Path .env.local)) { Copy-Item .env.example .env.local }
   ```

2. In Firebase Console, open **Project settings → Your apps**. Copy the web app’s `apiKey`, `authDomain`, `projectId`, and `appId` into the matching `VITE_FIREBASE_` fields in `.env.local`. Enable **Email/Password** under **Authentication → Sign-in method** and apply the project’s [Firestore rules](firestore.rules).

3. Sign in to Google Cloud with an account authorized to access the same Firebase project. Replace `YOUR_FIREBASE_PROJECT_ID` with your project ID.

   ```powershell
   gcloud auth application-default login --project YOUR_FIREBASE_PROJECT_ID
   ```

4. For an empty Firestore database, follow [Import the initial catalog](#import-the-initial-catalog). An existing Firestore catalog is ready to use.

5. Start the app in one terminal and open the URL printed by Vite.

   ```powershell
   npm.cmd run dev
   ```

| Service | Default port | Individual command |
| --- | --- | --- |
| Vite storefront | `5173` | `npm.cmd run dev:client` |
| Express storefront API | `3001` | `npm.cmd run server` |
| Standalone Paymob server | `5000` | `npm.cmd run paymob` |

`npm.cmd run dev` starts all three services. Vite forwards `/api` requests to the Express storefront API on port `3001`, including the storefront’s payment requests. If a port is already in use, stop the earlier instance or start the needed services individually.

### Import the initial catalog

The import fetches men’s and women’s watches from [DummyJSON](https://dummyjson.com/docs/products) and saves them to Firestore. The shop and checkout use the Firestore catalog after import.

The current `src/data/watchApi.js` contains JSX, which Node.js cannot load for `catalog:seed`. For a fresh Git checkout, restore the working import adapter locally before seeding:

```powershell
git restore --source=2b5837940dd25def53f78da97182e38e1606194a -- src/data/watchApi.js
npm.cmd run catalog:seed
```

For a ZIP download, copy the [working adapter](https://github.com/nhahub/NHA-5-044/blob/2b5837940dd25def53f78da97182e38e1606194a/src/data/watchApi.js) into `src/data/watchApi.js` before running the seed command. The seed records when it completes, so reruns preserve catalog edits.

## Paymob test checkout

Cash on Delivery uses the Firebase setup above. For card checkout, create a root `.env` file with the matching Paymob test integration credentials.

```dotenv
PAYMOB_SECRET_KEY=
PAYMOB_PUBLIC_KEY=
PAYMOB_INTEGRATION_ID=
PAYMOB_HMAC_SECRET=
FRONTEND_URL=http://localhost:5173
PAYMOB_USD_TO_EGP=
# Set when testing server-to-server callbacks
APP_URL=
```

- `FRONTEND_URL` is the storefront address that receives the browser redirect at `/payment/callback`. Set it to the actual Vite URL if the port changes.
- `PAYMOB_USD_TO_EGP` is the conversion rate the API uses to turn the USD catalog price into the EGP amount sent to Paymob. Set it explicitly for your test. The code defaults to `1`.
- `APP_URL` is the public HTTPS base URL that forwards requests to the storefront API. Paymob sends server callbacks to `APP_URL/api/paymob-webhook`.
- Keep `.env` and `.env.local` local. Use the `VITE_` prefix for browser configuration only.

The checkout starts a session with `POST /api/payments/session`, opens Paymob’s hosted checkout, and handles the return through `/payment/callback`. Use this flow with **test credentials**. The current confirmation code needs mandatory signature verification before it can be used for live payments. [Paymob callback and HMAC documentation](https://developers.paymob.com/paymob-docs/developers/webhook-callbacks-and-hmac/hmac)

## Accounts and staff access

| Page | Use |
| --- | --- |
| `/shop` | Browse products |
| `/register` and `/login` | Create an account or sign in |
| `/checkout` and `/orders` | Place an order and see its status |
| `/admin/login` | Sign in as staff |
| `/admin` | View dashboard totals and the orders-by-status chart |

To grant staff access, register the user and copy their **User UID** from **Firebase Console → Authentication → Users**. Run the command with Firebase Admin credentials for the same project.

```powershell
npm.cmd run admin:role -- grant FIREBASE_UID
```

Have the user sign out and sign in again at `/admin/login` to pick up the new role. To remove staff access, run `npm.cmd run admin:role -- revoke FIREBASE_UID`.

## Test with the Firebase emulators

Install the project dependencies and Java 21 or newer. For a fresh emulator catalog, restore the working adapter as described in [Import the initial catalog](#import-the-initial-catalog), then run the seed in Terminal 2 below. Use the same `demo-watch-heaven` project ID across all three terminals.

**Terminal 1 — Firebase emulators**

```powershell
npx.cmd firebase-tools emulators:start --only auth,firestore --project demo-watch-heaven
```

**Terminal 2 — storefront API**

```powershell
$env:FIREBASE_PROJECT_ID = 'demo-watch-heaven'
$env:FIREBASE_AUTH_EMULATOR_HOST = '127.0.0.1:9099'
$env:FIRESTORE_EMULATOR_HOST = '127.0.0.1:8080'
npm.cmd run catalog:seed
npm.cmd run server
```

**Terminal 3 — Vite storefront**

```powershell
$env:VITE_FIREBASE_PROJECT_ID = 'demo-watch-heaven'
$env:VITE_FIREBASE_API_KEY = 'demo-api-key'
$env:VITE_FIREBASE_AUTH_DOMAIN = 'demo-watch-heaven.firebaseapp.com'
$env:VITE_FIREBASE_APP_ID = '1:1234567890:web:demo'
$env:VITE_FIREBASE_AUTH_EMULATOR_URL = 'http://127.0.0.1:9099'
npm.cmd run dev:client
```

Register a test customer, place a Cash on Delivery order, and check it in **Orders**. For a staff test, register a separate account. In another terminal with the same three emulator variables as Terminal 2, look up its UID and grant the role. Replace `staff@example.test` with the email used during signup.

```powershell
node --input-type=module -e "import { auth } from './server/firebase.js'; console.log((await auth.getUserByEmail(process.argv[1])).uid)" staff@example.test
npm.cmd run admin:role -- grant FIREBASE_UID
```

Sign in as staff and view the new order in **Dashboard**. Advance its status and reload the dashboard and customer order history to verify the update. Run `npm.cmd run build` to check the frontend build.

## Project structure

| Location | Purpose |
| --- | --- |
| [`src/`](src/) | React storefront, checkout, accounts, and staff dashboard |
| [`server/`](server/) | Express storefront API, Firebase Admin setup, and staff and catalog scripts |
| [`server/payments.js`](server/payments.js) | Storefront Paymob sessions, confirmations, and webhooks |
| [`server.js`](server.js) | Standalone Paymob service |
| [`firestore.rules`](firestore.rules) | Direct Firestore access rules |
| [`ORDER_SCHEMA.md`](ORDER_SCHEMA.md) | Example Cash on Delivery order document |

The Express API checks Firebase ID tokens for customer orders and verifies staff permissions for admin actions. It calculates totals from Firestore and saves each order and stock reduction in one transaction. Items retain their purchase-time names and prices.

Hero photo by [K8 on Unsplash](https://unsplash.com/photos/round-white-and-gold-colored-analog-watch-on-brown-stone-_2UmFU4WHNs).
