const APP_TITLE = "Anjali German Language Classes";
const DATABASE_NAME = "anjali-invoice-browser";
const STORE_NAME = "invoices";
const FALLBACK_KEY = "anjali-invoices-v1";
const AUTH_KEY = "anjali-invoice-account-v1";
const SESSION_KEY = "anjali-invoice-session-v1";
const DATABASE_VERSION = 1;
const PASSWORD_ITERATIONS = 120000;

const ones = [
    "Zero", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine",
    "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"
];
const tens = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];

function numberToWords(value) {
    if (value < 20) return ones[value];
    if (value < 100) {
        const remainder = value % 10;
        return remainder === 0 ? tens[Math.floor(value / 10)] : `${tens[Math.floor(value / 10)]}-${ones[remainder]}`;
    }
    if (value < 1000) {
        const remainder = value % 100;
        const prefix = `${ones[Math.floor(value / 100)]} Hundred`;
        return remainder === 0 ? prefix : `${prefix} ${numberToWords(remainder)}`;
    }
    if (value < 100000) {
        const remainder = value % 1000;
        const prefix = `${numberToWords(Math.floor(value / 1000))} Thousand`;
        return remainder === 0 ? prefix : `${prefix} ${numberToWords(remainder)}`;
    }
    if (value < 10000000) {
        const remainder = value % 100000;
        const prefix = `${numberToWords(Math.floor(value / 100000))} Lakh`;
        return remainder === 0 ? prefix : `${prefix} ${numberToWords(remainder)}`;
    }

    const remainder = value % 10000000;
    const prefix = `${numberToWords(Math.floor(value / 10000000))} Crore`;
    return remainder === 0 ? prefix : `${prefix} ${numberToWords(remainder)}`;
}

function amountToWords(value) {
    const rounded = Math.round((value + Number.EPSILON) * 100) / 100;
    const rupees = Math.floor(rounded);
    const paise = Math.round((rounded - rupees) * 100);
    const rupeeText = rupees === 0
        ? "Zero Rupees"
        : rupees === 1
            ? "One Rupee"
            : `${numberToWords(rupees)} Rupees`;

    if (paise === 0) return `${rupeeText} Only`;

    const paiseText = paise === 1 ? "One Paisa" : `${numberToWords(paise)} Paise`;
    return `${rupeeText} and ${paiseText} Only`;
}

function escapeHtml(value) {
    return String(value ?? "")
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;")
        .replaceAll("'", "&#039;");
}

function todayIso() {
    const today = new Date();
    const offset = today.getTimezoneOffset() * 60000;
    return new Date(today.getTime() - offset).toISOString().slice(0, 10);
}

function formatDate(value) {
    const date = new Date(`${value}T00:00:00`);
    if (Number.isNaN(date.getTime())) throw new Error("Enter a valid date.");
    return new Intl.DateTimeFormat("en-GB", {
        day: "2-digit",
        month: "short",
        year: "numeric"
    }).format(date);
}

function formatCurrency(value) {
    return Number(value).toLocaleString("en-IN", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    });
}

function normalizeMobile(value) {
    let digits = String(value).replace(/\D/g, "");
    if (digits.length === 12 && digits.startsWith("91")) digits = digits.slice(2);
    return digits;
}

function splitStudentNames(value) {
    return String(value).split(/\r?\n/).map((name) => name.trim()).filter(Boolean);
}

function studentSummary(value) {
    const names = splitStudentNames(value);
    if (names.length <= 1) return names[0] || value;
    return `${names[0]} +${names.length - 1} more`;
}

function randomSalt() {
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    return [...bytes].map((value) => value.toString(16).padStart(2, "0")).join("");
}

async function deriveHash(value, salt) {
    if (!crypto?.subtle) {
        throw new Error("Secure browser storage is unavailable. Use a current browser over HTTPS.");
    }
    const key = await crypto.subtle.importKey(
        "raw",
        new TextEncoder().encode(value),
        "PBKDF2",
        false,
        ["deriveBits"]
    );
    const bits = await crypto.subtle.deriveBits(
        {
            name: "PBKDF2",
            salt: new TextEncoder().encode(salt),
            iterations: PASSWORD_ITERATIONS,
            hash: "SHA-256"
        },
        key,
        256
    );
    return [...new Uint8Array(bits)].map((valueByte) => valueByte.toString(16).padStart(2, "0")).join("");
}

function readAccount() {
    try {
        return JSON.parse(localStorage.getItem(AUTH_KEY) || "null");
    } catch {
        return null;
    }
}

function normalizedMobile(value) {
    const digits = normalizeMobile(value);
    if (digits.length !== 10) throw new Error("Mobile number must contain 10 digits.");
    return digits;
}

function isAuthenticated() {
    const account = readAccount();
    return Boolean(account && sessionStorage.getItem(SESSION_KEY) === account.login_id);
}

async function registerAccount(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const loginId = String(data.get("login_id") || "").trim();
    const mobile = normalizedMobile(String(data.get("mobile") || ""));
    const dateOfBirth = String(data.get("date_of_birth") || "");
    const password = String(data.get("password") || "");

    try {
        if (loginId.length < 4) throw new Error("Login ID must be at least 4 characters.");
        if (password.length < 8) throw new Error("Password must be at least 8 characters.");
        if (String(data.get("confirm_password") || "") !== password) throw new Error("Passwords do not match.");
        if (!dateOfBirth) throw new Error("Date of birth is required.");

        const salt = randomSalt();
        const account = {
            version: 1,
            login_id: loginId,
            password_salt: salt,
            password_hash: await deriveHash(password, salt),
            recovery_salt: randomSalt(),
            recovery_hash: ""
        };
        account.recovery_hash = await deriveHash(`${loginId}|${mobile}|${dateOfBirth}`, account.recovery_salt);
        localStorage.setItem(AUTH_KEY, JSON.stringify(account));
        sessionStorage.setItem(SESSION_KEY, loginId);
        await openApplication();
    } catch (error) {
        showAuthError(error instanceof Error ? error.message : "Unable to create the account.");
    }
}

async function login(event) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const account = readAccount();

    try {
        if (!account) throw new Error("No account exists in this browser. Create an account first.");
        const loginId = String(data.get("login_id") || "").trim();
        const passwordHash = await deriveHash(String(data.get("password") || ""), account.password_salt);
        if (loginId !== account.login_id || passwordHash !== account.password_hash) {
            throw new Error("Login ID or password is incorrect.");
        }
        sessionStorage.setItem(SESSION_KEY, loginId);
        await openApplication();
    } catch (error) {
        showAuthError(error instanceof Error ? error.message : "Unable to log in.");
    }
}

async function resetPassword(event) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const account = readAccount();

    try {
        if (!account) throw new Error("No account exists in this browser.");
        const loginId = String(data.get("login_id") || "").trim();
        const mobile = normalizedMobile(String(data.get("mobile") || ""));
        const dateOfBirth = String(data.get("date_of_birth") || "");
        const recoveryHash = await deriveHash(
            `${loginId}|${mobile}|${dateOfBirth}`,
            account.recovery_salt
        );
        if (recoveryHash !== account.recovery_hash || loginId !== account.login_id) {
            throw new Error("Login ID, mobile number, or date of birth does not match.");
        }

        const password = String(data.get("new_password") || "");
        if (password.length < 8) throw new Error("New password must be at least 8 characters.");
        if (String(data.get("confirm_password") || "") !== password) throw new Error("Passwords do not match.");
        account.password_salt = randomSalt();
        account.password_hash = await deriveHash(password, account.password_salt);
        localStorage.setItem(AUTH_KEY, JSON.stringify(account));
        renderAuth("login", "Password reset. Log in with your new password.");
    } catch (error) {
        showAuthError(error instanceof Error ? error.message : "Unable to reset the password.");
    }
}

function showAuthError(message) {
    const element = document.querySelector("[data-auth-error]");
    if (!element) return;
    element.textContent = message;
    element.classList.remove("is-hidden");
}

class InvoiceStorage {
    constructor() {
        this.database = null;
        this.mode = "indexeddb";
    }

    async init() {
        try {
            await this.openIndexedDb();
        } catch (error) {
            console.warn("IndexedDB unavailable; using localStorage.", error);
            this.mode = "localStorage";
            if (!localStorage.getItem(FALLBACK_KEY)) {
                localStorage.setItem(FALLBACK_KEY, "[]");
            }
        }
    }

    openIndexedDb() {
        return new Promise((resolve, reject) => {
            if (!("indexedDB" in window)) {
                reject(new Error("IndexedDB is unavailable."));
                return;
            }

            const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
            request.onupgradeneeded = () => {
                const database = request.result;
                if (!database.objectStoreNames.contains(STORE_NAME)) {
                    const store = database.createObjectStore(STORE_NAME, { keyPath: "id" });
                    store.createIndex("invoice_number", "invoice_number", { unique: true });
                }
            };
            request.onsuccess = () => {
                this.database = request.result;
                resolve();
            };
            request.onerror = () => reject(request.error);
            request.onblocked = () => reject(new Error("Invoice database is blocked by another tab."));
        });
    }

    all() {
        if (this.mode === "localStorage") {
            const invoices = JSON.parse(localStorage.getItem(FALLBACK_KEY) || "[]");
            return Promise.resolve(invoices.sort((left, right) => right.id - left.id));
        }

        return new Promise((resolve, reject) => {
            const request = this.database.transaction(STORE_NAME, "readonly")
                .objectStore(STORE_NAME)
                .getAll();
            request.onsuccess = () => resolve(request.result.sort((left, right) => right.id - left.id));
            request.onerror = () => reject(request.error);
        });
    }

    add(invoice) {
        if (this.mode === "localStorage") {
            const invoices = JSON.parse(localStorage.getItem(FALLBACK_KEY) || "[]");
            invoices.push(invoice);
            localStorage.setItem(FALLBACK_KEY, JSON.stringify(invoices));
            return Promise.resolve();
        }

        return new Promise((resolve, reject) => {
            const transaction = this.database.transaction(STORE_NAME, "readwrite");
            transaction.objectStore(STORE_NAME).add(invoice);
            transaction.oncomplete = resolve;
            transaction.onerror = () => reject(transaction.error);
        });
    }

}

const storage = new InvoiceStorage();
const state = {
    invoices: [],
    currentInvoice: null
};

function nextInvoiceData() {
    const nextId = state.invoices.reduce((highest, invoice) => Math.max(highest, invoice.id), 0) + 1;
    return {
        id: nextId,
        invoice_number: `A-${String(nextId).padStart(5, "0")}`
    };
}

function appHeader() {
    return `
        <header class="app-header">
            <a class="brand" href="#" aria-label="${escapeHtml(APP_TITLE)} home">
                <span class="brand-mark" aria-hidden="true">AG</span>
                <span>
                    <strong>${escapeHtml(APP_TITLE)}</strong>
                    <small>Offline invoice manager</small>
                </span>
            </a>
            <div class="header-actions">
                <a class="header-action" href="#invoice-form">New invoice</a>
                <button type="button" class="header-action logout-button" data-logout>Log out</button>
            </div>
        </header>
    `;
}

function option(value, selected, label = value) {
    return `<option value="${escapeHtml(value)}"${selected === value ? " selected" : ""}>${escapeHtml(label)}</option>`;
}

function lineItemRow(item = {}) {
    return `
        <div class="line-item-row" data-line-item>
            <label>
                <span>Student name</span>
                <input type="text" name="student_name[]" value="${escapeHtml(item.student_name || "")}" placeholder="Enter student name" required autocomplete="name">
            </label>
            <label>
                <span>Fee (INR)</span>
                <input type="number" name="student_fee[]" value="${escapeHtml(item.fee || "")}" min="0" step="0.01" placeholder="3500" required data-fee-input inputmode="decimal">
            </label>
            <button type="button" class="remove-row-button" data-remove-line-item aria-label="Remove student row">Remove</button>
        </div>
    `;
}

function historyRows() {
    if (state.invoices.length === 0) {
        return '<tr><td colspan="9" class="empty-state">No invoices created yet.</td></tr>';
    }

    return state.invoices.slice(0, 10).map((invoice) => {
        const statusClass = invoice.payment_status === "Paid" ? "paid" : "pending";
        return `
            <tr>
                <td data-label="Invoice No."><strong>${escapeHtml(invoice.invoice_number)}</strong></td>
                <td data-label="Date">${escapeHtml(invoice.invoice_date)}</td>
                <td data-label="Type">${escapeHtml(invoice.invoice_type)}</td>
                <td data-label="Company">${escapeHtml(invoice.company_name || "-")}</td>
                <td data-label="Student">${escapeHtml(studentSummary(invoice.student_name))}</td>
                <td data-label="Class">${escapeHtml(invoice.course_name)}</td>
                <td data-label="Status"><span class="status-pill ${statusClass}">${escapeHtml(invoice.payment_status)}</span></td>
                <td data-label="Fees">Rs. ${formatCurrency(invoice.fees)}</td>
                <td class="history-action"><a href="#invoice/${encodeURIComponent(invoice.invoice_number)}">Open <span aria-hidden="true">→</span></a></td>
            </tr>
        `;
    }).join("");
}

function renderHome() {
    document.body.className = "page-shell";
    const next = nextInvoiceData();
    document.getElementById("app").innerHTML = `
        ${appHeader()}
        <main class="layout">
            <section class="page-intro" aria-labelledby="page-title">
                <div>
                    <p class="eyebrow">Offline invoice studio</p>
                    <h1 id="page-title">Simple invoices.<br>Ready to print.</h1>
                    <p class="hero-text">Create, save, reopen, and print invoices without Python or an internet connection.</p>
                </div>
                <div class="hero-meta" aria-label="Application information">
                    <div><span>Next invoice</span><strong>${escapeHtml(next.invoice_number)}</strong></div>
                    <div><span>Storage</span><strong>This browser</strong></div>
                </div>
            </section>

            <section class="form-card" aria-labelledby="form-title">
                <div class="card-heading">
                    <div><p class="eyebrow">Invoice details</p><h2 id="form-title">Create invoice</h2></div>
                    <span class="step-badge">Works offline</span>
                </div>
                <div class="flash error is-hidden" role="alert" data-form-error></div>
                <form class="invoice-form" id="invoice-form">
                    <fieldset class="form-section">
                        <legend>Invoice information</legend>
                        <div class="field-grid field-grid-wide">
                            <label><span>Invoice date</span><input type="date" name="invoice_date" value="${todayIso()}" required></label>
                            <label><span>Invoice for</span>
                                <select name="invoice_type" required data-invoice-type>
                                    ${option("Student", "Student")}
                                    ${option("Company", "Student")}
                                </select>
                            </label>
                        </div>
                        <div class="field-grid" data-company-fields>
                            <label data-company-field><span>Company name</span><input type="text" name="company_name" placeholder="Enter company name" autocomplete="organization"></label>
                            <label data-company-mobile-field><span>Company mobile no.</span><input type="tel" name="company_mobile" maxlength="14" placeholder="9876543210" inputmode="tel" autocomplete="tel"></label>
                            <label class="full-width" data-company-address-field><span>Company address <small>Optional</small></span><textarea name="company_address" rows="3" placeholder="Enter company address" autocomplete="street-address"></textarea></label>
                        </div>
                        <div class="field-grid" data-student-fields>
                            <label data-student-mobile-field><span>Student mobile no.</span><input type="tel" name="student_mobile" maxlength="14" placeholder="9876543210" inputmode="tel" autocomplete="tel"></label>
                            <label data-student-address-field><span>Student address</span><textarea name="student_address" rows="3" placeholder="Enter student address" autocomplete="street-address"></textarea></label>
                        </div>
                    </fieldset>

                    <fieldset class="form-section">
                        <legend>Class &amp; fee</legend>
                        <label><span>Which class</span><input type="text" name="course_name" placeholder="A1 Beginner Batch / B1 Weekend Batch" required></label>
                        <section class="line-items-card" aria-label="Student fee entries">
                            <div class="line-items-header">
                                <div>
                                    <h3>Student fee entries</h3>
                                    <p data-line-item-note>Student invoice allows exactly one student row.</p>
                                </div>
                                <button type="button" class="button secondary add-row-button" data-add-line-item>+ Add student</button>
                            </div>
                            <div class="line-items-list" data-line-items>${lineItemRow()}</div>
                        </section>
                        <div class="field-grid">
                            <label><span>Class mode</span><select name="class_mode" required>${option("Online", "Online")}${option("Offline", "Online")}</select></label>
                            <label><span>Class start date</span><input type="date" name="class_start_date" required></label>
                        </div>
                    </fieldset>

                    <fieldset class="form-section">
                        <legend>Payment</legend>
                        <div class="field-grid">
                            <label><span>Payment method</span><select name="payment_method" required>${option("UPI", "UPI")}${option("Account Transfer", "UPI")}</select></label>
                            <label><span>Fees status</span><select name="payment_status" required>${option("Paid", "Paid")}${option("Not Paid", "Paid")}</select></label>
                        </div>
                        <div class="total-preview-card" data-total-preview aria-live="polite">
                            <span>Invoice total</span><strong data-total-amount>Rs. 0.00</strong><p data-total-words>Zero Rupees Only</p>
                        </div>
                    </fieldset>
                    <button type="submit" class="submit-button">Generate invoice</button>
                </form>
            </section>

            <section class="history-card" aria-labelledby="history-title">
                <div class="section-heading">
                    <div><p class="eyebrow">Recent activity</p><h2 id="history-title">Invoice history</h2></div>
                    <p class="section-text">The latest 10 invoices saved in this browser.</p>
                </div>
                <div class="table-wrap">
                    <table class="history-table">
                        <thead><tr>
                            <th scope="col">Invoice No.</th><th scope="col">Date</th><th scope="col">Type</th>
                            <th scope="col">Company</th><th scope="col">Student</th><th scope="col">Class</th>
                            <th scope="col">Status</th><th scope="col">Fees</th>
                            <th scope="col"><span class="visually-hidden">View invoice</span></th>
                        </tr></thead>
                        <tbody>${historyRows()}</tbody>
                    </table>
                </div>
            </section>
        </main>
    `;

    bindHomeEvents();
    document.querySelector("[data-logout]")?.addEventListener("click", () => {
        sessionStorage.removeItem(SESSION_KEY);
        location.hash = "";
        renderAuth("login");
    });
}

function setHidden(element, hidden) {
    if (!element) return;
    element.classList.toggle("is-hidden", hidden);
    element.querySelectorAll("input, textarea").forEach((input) => {
        input.required = false;
        if (hidden) input.value = "";
    });
}

function syncInvoiceType(form) {
    const isCompany = form.elements.invoice_type.value === "Company";
    const companyFields = form.querySelector("[data-company-fields]");
    const studentFields = form.querySelector("[data-student-fields]");
    setHidden(companyFields, !isCompany);
    setHidden(studentFields, isCompany);

    if (isCompany) {
        form.elements.company_name.required = true;
        form.elements.company_mobile.required = true;
    } else {
        form.elements.student_mobile.required = true;
        form.elements.student_address.required = true;
        const rows = form.querySelectorAll("[data-line-item]");
        rows.forEach((row, index) => {
            if (index > 0) row.remove();
        });
    }

    form.querySelector("[data-add-line-item]").disabled = !isCompany;
    form.querySelector("[data-line-item-note]").textContent = isCompany
        ? "Company invoice can include one or more student rows with individual fees."
        : "Student invoice allows exactly one student row.";
}

function updateTotals(form) {
    const total = [...form.querySelectorAll("[data-fee-input]")].reduce((sum, input) => {
        const value = Number(input.value);
        return Number.isFinite(value) && value > 0 ? sum + value : sum;
    }, 0);
    form.querySelector("[data-total-amount]").textContent = `Rs. ${formatCurrency(total)}`;
    form.querySelector("[data-total-words]").textContent = amountToWords(total);
}

function showFormError(message) {
    const element = document.querySelector("[data-form-error]");
    element.textContent = message;
    element.classList.remove("is-hidden");
    element.scrollIntoView({ behavior: "smooth", block: "center" });
}

function parseLineItems(form, invoiceType) {
    const names = [...form.querySelectorAll('[name="student_name[]"]')];
    const fees = [...form.querySelectorAll('[name="student_fee[]"]')];
    const items = [];

    for (let index = 0; index < Math.max(names.length, fees.length); index += 1) {
        const studentName = names[index]?.value.trim() || "";
        const rawFee = fees[index]?.value.trim() || "";
        if (!studentName && !rawFee) continue;
        if (!studentName) throw new Error(`Student name is required for row ${index + 1}.`);
        if (!rawFee) throw new Error(`Fee is required for row ${index + 1}.`);

        const fee = Number(rawFee);
        if (!Number.isFinite(fee) || fee <= 0) throw new Error("Fees must be greater than zero.");
        items.push({
            id: index + 1,
            student_name: studentName,
            fee: fee.toFixed(2)
        });
    }

    if (items.length === 0) throw new Error("Add at least one student fee row.");
    if (invoiceType === "Student" && items.length !== 1) {
        throw new Error("Student invoice must contain exactly one student row.");
    }
    return items;
}

async function submitInvoice(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const error = document.querySelector("[data-form-error]");
    error.classList.add("is-hidden");

    const data = new FormData(form);
    const invoiceType = String(data.get("invoice_type") || "");
    const courseName = String(data.get("course_name") || "").trim();
    const classMode = String(data.get("class_mode") || "");
    const paymentMethod = String(data.get("payment_method") || "");
    const paymentStatus = String(data.get("payment_status") || "");
    const invoiceDateRaw = String(data.get("invoice_date") || "");
    const classStartDateRaw = String(data.get("class_start_date") || "");

    try {
        if (!invoiceDateRaw) throw new Error("Invoice date is required.");
        if (!invoiceType) throw new Error("Invoice type is required.");
        if (!courseName) throw new Error("Class name is required.");
        if (!classMode) throw new Error("Class mode is required.");
        if (!paymentMethod) throw new Error("Payment method is required.");
        if (!paymentStatus) throw new Error("Payment status is required.");
        if (!classStartDateRaw) throw new Error("Class start date is required.");

        const companyName = String(data.get("company_name") || "").trim();
        let companyMobile = String(data.get("company_mobile") || "").trim();
        const companyAddress = String(data.get("company_address") || "").trim();
        let studentMobile = String(data.get("student_mobile") || "").trim();
        const studentAddress = String(data.get("student_address") || "").trim();

        if (invoiceType === "Company" && !companyName) throw new Error("Company name is required for Company invoice.");
        if (invoiceType === "Company" && !companyMobile) throw new Error("Company mobile number is required for Company invoice.");
        if (invoiceType === "Student" && !studentMobile) throw new Error("Student mobile number is required for Student invoice.");
        if (invoiceType === "Student" && !studentAddress) throw new Error("Student address is required for Student invoice.");

        const items = parseLineItems(form, invoiceType);
        const total = items.reduce((sum, item) => sum + Number(item.fee), 0);
        const next = nextInvoiceData();
        companyMobile = invoiceType === "Company" ? normalizeMobile(companyMobile) : "";
        studentMobile = invoiceType === "Student" ? normalizeMobile(studentMobile) : "";

        const invoice = {
            ...next,
            invoice_date: formatDate(invoiceDateRaw),
            invoice_type: invoiceType,
            company_name: invoiceType === "Company" ? companyName : "",
            company_mobile: companyMobile,
            company_address: invoiceType === "Company" ? companyAddress : "",
            student_mobile: studentMobile,
            student_address: invoiceType === "Student" ? studentAddress : "",
            student_name: items.map((item) => item.student_name).join("\n"),
            course_name: courseName,
            class_mode: classMode,
            payment_method: paymentMethod,
            payment_status: paymentStatus,
            class_start_date: formatDate(classStartDateRaw),
            fees: total.toFixed(2),
            amount_words: amountToWords(total),
            created_at: new Date().toISOString().replace(/\.\d{3}Z$/, ""),
            items
        };

        await storage.add(invoice);
        state.invoices = [invoice, ...state.invoices];
        window.location.hash = `invoice/${encodeURIComponent(invoice.invoice_number)}`;
    } catch (failure) {
        showFormError(failure instanceof Error ? failure.message : "Unable to save this invoice.");
    }
}

function bindHomeEvents() {
    const form = document.getElementById("invoice-form");
    const list = form.querySelector("[data-line-items]");

    form.addEventListener("submit", submitInvoice);
    form.elements.invoice_type.addEventListener("change", () => {
        syncInvoiceType(form);
        updateTotals(form);
    });
    form.querySelector("[data-add-line-item]").addEventListener("click", () => {
        if (form.elements.invoice_type.value === "Company") {
            list.insertAdjacentHTML("beforeend", lineItemRow());
        }
    });
    list.addEventListener("click", (event) => {
        const button = event.target.closest("[data-remove-line-item]");
        if (!button) return;
        const rows = list.querySelectorAll("[data-line-item]");
        if (rows.length === 1) {
            rows[0].querySelector('[name="student_name[]"]').value = "";
            rows[0].querySelector('[name="student_fee[]"]').value = "";
        } else {
            button.closest("[data-line-item]").remove();
        }
        updateTotals(form);
    });
    form.addEventListener("input", (event) => {
        if (event.target.matches("[data-fee-input]")) updateTotals(form);
    });

    syncInvoiceType(form);
    updateTotals(form);
}

function invoiceItems(invoice) {
    if (invoice.items?.length) return invoice.items;
    return [{
        student_name: studentSummary(invoice.student_name),
        fee: invoice.fees
    }];
}

function renderInvoice(invoice) {
    document.body.className = "invoice-body";
    const isCompany = invoice.invoice_type === "Company";
    const students = splitStudentNames(invoice.student_name).join(", ");
    const billingDetails = isCompany
        ? `
            <p><strong>Company:</strong> ${escapeHtml(invoice.company_name)}</p>
            <p><strong>Mobile:</strong> ${escapeHtml(invoice.company_mobile)}</p>
            ${invoice.company_address ? `<p class="full-row address-row"><strong>Address:</strong> ${escapeHtml(invoice.company_address)}</p>` : ""}
        `
        : `
            <p><strong>Student Mobile:</strong> ${escapeHtml(invoice.student_mobile)}</p>
            ${invoice.student_address ? `<p class="full-row address-row"><strong>Address:</strong> ${escapeHtml(invoice.student_address)}</p>` : ""}
        `;
    const itemRows = invoiceItems(invoice).map((item) => `
        <tr>
            <td>${escapeHtml(invoice.course_name)} fee for ${escapeHtml(item.student_name)}</td>
            <td>Rs. ${formatCurrency(item.fee)}</td>
        </tr>
    `).join("");

    document.getElementById("app").innerHTML = `
        <main class="invoice-page">
            <section class="invoice-sheet">
                <div class="invoice-badge"><span>Invoice No.</span><strong>${escapeHtml(invoice.invoice_number)}</strong></div>
                <header class="invoice-header">
                    <div><p class="eyebrow">Fee Receipt</p><h1>${escapeHtml(APP_TITLE)}</h1><p class="muted">Professional invoice for German language class fees</p></div>
                </header>
                <section class="invoice-grid">
                    <div class="invoice-block">
                        <h2>Billing Details</h2>
                        <div class="detail-grid compact-grid">
                            <p><strong>Invoice For:</strong> ${escapeHtml(invoice.invoice_type)}</p>
                            ${billingDetails}
                            <p class="full-row"><strong>Student Name(s):</strong> ${escapeHtml(students)}</p>
                            <p><strong>Class:</strong> ${escapeHtml(invoice.course_name)}</p>
                            <p><strong>Class Mode:</strong> ${escapeHtml(invoice.class_mode)}</p>
                            <p class="full-row"><strong>Class Start Date:</strong> ${escapeHtml(invoice.class_start_date)}</p>
                        </div>
                    </div>
                    <div class="invoice-block">
                        <h2>Payment Details</h2>
                        <div class="detail-grid compact-grid">
                            <p><strong>Invoice Date:</strong> ${escapeHtml(invoice.invoice_date)}</p>
                            <p><strong>Payment Method:</strong> ${escapeHtml(invoice.payment_method)}</p>
                            <p><strong>Fees Status:</strong> ${escapeHtml(invoice.payment_status)}</p>
                            <p><strong>Stored On:</strong> ${escapeHtml(String(invoice.created_at).replace("T", " "))}</p>
                        </div>
                    </div>
                </section>
                <section class="invoice-table-wrap">
                    <table class="invoice-table">
                        <thead><tr><th>Description</th><th>Amount (INR)</th></tr></thead>
                        <tbody>${itemRows}</tbody>
                        <tfoot><tr><th>Total</th><th>Rs. ${formatCurrency(invoice.fees)}</th></tr></tfoot>
                    </table>
                </section>
                <section class="amount-card"><p class="eyebrow">Amount In Words</p><h2>${escapeHtml(invoice.amount_words)}</h2></section>
                <section class="status-card"><p class="eyebrow">Fees Section</p><h2>${escapeHtml(invoice.payment_status)}</h2><p class="muted">This invoice records whether the fee for this batch has been paid or is still pending.</p></section>
                <footer class="invoice-footer">
                    <div><p class="muted">Issued by</p><strong>${escapeHtml(APP_TITLE)}</strong></div>
                    <div class="invoice-actions no-print">
                        <a class="button secondary" href="#">Create another</a>
                        <button type="button" class="button" data-print>Print / save PDF</button>
                    </div>
                </footer>
            </section>
        </main>
    `;
    document.querySelector("[data-print]").addEventListener("click", () => window.print());
}

function route() {
    if (!isAuthenticated()) {
        renderAuth(readAccount() ? "login" : "register");
        return;
    }
    if (location.hash.startsWith("#invoice/")) {
        const invoiceNumber = decodeURIComponent(location.hash.slice("#invoice/".length));
        const invoice = state.invoices.find((item) => item.invoice_number === invoiceNumber);
        if (invoice) {
            renderInvoice(invoice);
            return;
        }
    }
    renderHome();
}

async function openApplication() {
    try {
        await storage.init();
        state.invoices = await storage.all();
        route();
    } catch (error) {
        document.getElementById("app").innerHTML = `
            <main class="layout">
                <section class="form-card">
                    <h1>Unable to open invoice storage</h1>
                    <div class="flash error">${escapeHtml(error instanceof Error ? error.message : "Unknown storage error.")}</div>
                    <p>Check browser storage permissions, then reopen this file.</p>
                </section>
            </main>
        `;
    }
}

function renderAuth(mode, notice = "") {
    document.body.className = "page-shell auth-page";
    const accountExists = Boolean(readAccount());
    const title = mode === "register"
        ? "Create your account"
        : mode === "reset"
            ? "Reset your password"
            : "Welcome back";
    const description = mode === "register"
        ? "Create one local account for this browser. Mobile number and date of birth will be used only for password recovery."
        : mode === "reset"
            ? "Enter the same Login ID, mobile number, and date of birth used when the account was created."
            : "Log in to access invoices saved in this browser.";
    const formFields = mode === "register"
        ? `
            <label><span>Login ID</span><input type="text" name="login_id" minlength="4" autocomplete="username" required></label>
            <label><span>Mobile number</span><input type="tel" name="mobile" inputmode="tel" maxlength="14" autocomplete="tel" placeholder="9876543210" required></label>
            <label><span>Date of birth</span><input type="date" name="date_of_birth" autocomplete="bday" required></label>
            <label><span>Password</span><input type="password" name="password" minlength="8" autocomplete="new-password" required></label>
            <label><span>Confirm password</span><input type="password" name="confirm_password" minlength="8" autocomplete="new-password" required></label>
        `
        : mode === "reset"
            ? `
                <label><span>Login ID</span><input type="text" name="login_id" autocomplete="username" required></label>
                <label><span>Mobile number</span><input type="tel" name="mobile" inputmode="tel" maxlength="14" autocomplete="tel" placeholder="9876543210" required></label>
                <label><span>Date of birth</span><input type="date" name="date_of_birth" autocomplete="bday" required></label>
                <label><span>New password</span><input type="password" name="new_password" minlength="8" autocomplete="new-password" required></label>
                <label><span>Confirm new password</span><input type="password" name="confirm_password" minlength="8" autocomplete="new-password" required></label>
            `
            : `
                <label><span>Login ID</span><input type="text" name="login_id" autocomplete="username" required></label>
                <label><span>Password</span><input type="password" name="password" autocomplete="current-password" required></label>
            `;
    const submitText = mode === "register" ? "Create account" : mode === "reset" ? "Reset password" : "Log in";
    const links = mode === "register"
        ? ""
        : mode === "reset"
            ? '<button type="button" class="text-button" data-auth-mode="login">Back to login</button>'
            : '<button type="button" class="text-button" data-auth-mode="reset">Forgot password?</button>';

    document.getElementById("app").innerHTML = `
        <main class="auth-shell">
            <section class="auth-card" aria-labelledby="auth-title">
                <span class="brand-mark" aria-hidden="true">AG</span>
                <p class="eyebrow">Secure local access</p>
                <h1 id="auth-title">${title}</h1>
                <p class="muted">${description}</p>
                ${notice ? `<div class="flash success">${escapeHtml(notice)}</div>` : ""}
                <div class="flash error is-hidden" role="alert" data-auth-error></div>
                <form class="auth-form" data-auth-form>
                    ${formFields}
                    <button type="submit" class="submit-button">${submitText}</button>
                </form>
                <div class="auth-links">${links}</div>
                <p class="auth-note">Login protects this browser only. Data is stored locally on this device and is not synchronized online.</p>
                ${!accountExists && mode !== "register" ? '<button type="button" class="text-button" data-auth-mode="register">Create account</button>' : ""}
            </section>
        </main>
    `;

    const form = document.querySelector("[data-auth-form]");
    if (mode === "register") form.addEventListener("submit", registerAccount);
    else if (mode === "reset") form.addEventListener("submit", resetPassword);
    else form.addEventListener("submit", login);

    document.querySelectorAll("[data-auth-mode]").forEach((button) => {
        button.addEventListener("click", () => renderAuth(button.dataset.authMode));
    });
}

window.addEventListener("hashchange", route);
if (isAuthenticated()) openApplication();
else renderAuth(readAccount() ? "login" : "register");

if ("serviceWorker" in navigator && location.protocol !== "file:") {
    window.addEventListener("load", () => {
        navigator.serviceWorker.register("./sw.js").catch((error) => {
            console.warn("Offline app setup was unavailable.", error);
        });
    });
}
