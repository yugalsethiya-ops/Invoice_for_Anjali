const APP_TITLE = "Anjali German Language Classes";
const SUPABASE_URL = window.SUPABASE_CONFIG.url;
const SUPABASE_KEY = window.SUPABASE_CONFIG.publishableKey;
const supabase = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
    auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true
    }
});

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

function normalizedMobile(value) {
    const digits = normalizeMobile(value);
    if (digits.length !== 10) throw new Error("Mobile number must contain 10 digits.");
    return digits;
}

async function registerAccount(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const email = String(data.get("email") || "").trim().toLowerCase();
    const rawMobile = String(data.get("mobile") || "");
    const dateOfBirth = String(data.get("date_of_birth") || "");
    const password = String(data.get("password") || "");

    try {
        const mobile = normalizedMobile(rawMobile);
        if (!email) throw new Error("Email address is required.");
        if (password.length < 8) throw new Error("Password must be at least 8 characters.");
        if (String(data.get("confirm_password") || "") !== password) throw new Error("Passwords do not match.");
        if (!dateOfBirth) throw new Error("Date of birth is required.");

        const { data: authData, error } = await supabase.auth.signUp({
            email,
            password,
            options: {
                data: { mobile, date_of_birth: dateOfBirth },
                emailRedirectTo: new URL("./", window.location.href).href
            }
        });
        if (error) throw error;

        if (authData.session) {
            await openApplication();
            return;
        }
        renderAuth("confirmation", "Registration submitted. Confirm your email, then wait for admin approval before logging in.");
    } catch (error) {
        showAuthError(error instanceof Error ? error.message : "Unable to create the account.");
    }
}

async function login(event) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);

    try {
        const email = String(data.get("email") || "").trim().toLowerCase();
        const { error } = await supabase.auth.signInWithPassword({
            email,
            password: String(data.get("password") || "")
        });
        if (error) throw error;
        await openApplication();
    } catch (error) {
        showAuthError(error instanceof Error ? error.message : "Unable to log in.");
    }
}

async function resetPassword(event) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);

    try {
        const email = String(data.get("email") || "").trim().toLowerCase();
        const mobile = normalizedMobile(String(data.get("mobile") || ""));
        const dateOfBirth = String(data.get("date_of_birth") || "");
        const { data: matches, error: verifyError } = await supabase.rpc("verify_recovery", {
            recovery_email: email,
            recovery_mobile: mobile,
            recovery_date_of_birth: dateOfBirth
        });
        if (verifyError) throw verifyError;
        if (!matches) throw new Error("Email, mobile number, or date of birth does not match.");

        const redirectTo = new URL("./", window.location.href).href;
        const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo });
        if (error) throw error;
        renderAuth("confirmation", "Recovery link sent. Check your email to choose a new password.");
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

const state = {
    invoices: [],
    currentInvoice: null,
    user: null,
    profile: null
};

async function loadInvoices() {
    const { data, error } = await supabase
        .from("invoices")
        .select("id, invoice_number, data, created_at")
        .eq("owner_id", state.user.id)
        .order("created_at", { ascending: false });
    if (error) throw error;
    return (data || []).map((row) => ({
        ...row.data,
        id: row.data.id || row.id,
        database_id: row.id
    }));
}

async function saveInvoice(invoice) {
    const { data, error } = await supabase
        .from("invoices")
        .insert({
            owner_id: state.user.id,
            invoice_number: invoice.invoice_number,
            data: invoice
        })
        .select("id")
        .single();
    if (error) throw error;
    return data.id;
}

function nextInvoiceData() {
    const nextId = state.invoices.reduce((highest, invoice) => {
        const sequence = Number.parseInt(String(invoice.invoice_number || "").replace(/\D/g, ""), 10);
        return Number.isFinite(sequence) ? Math.max(highest, sequence) : highest;
    }, 0) + 1;
    return {
        id: nextId,
        invoice_number: `A-${String(nextId).padStart(5, "0")}`
    };
}

function appHeader() {
    const adminAction = state.profile?.role === "admin"
        ? '<a class="header-action admin-link" href="#admin" data-admin-link>Users</a>'
        : "";
    return `
        <header class="app-header">
            <a class="brand" href="#" aria-label="${escapeHtml(APP_TITLE)} home">
                <span class="brand-mark" aria-hidden="true">AG</span>
                <span>
                    <strong>${escapeHtml(APP_TITLE)}</strong>
                    <small>Cloud invoice manager</small>
                </span>
            </a>
            <div class="header-actions">
                <a class="header-action" href="#dashboard" data-dashboard-link>Dashboard</a>
                ${adminAction}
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
        const paymentStatus = getPaymentStatus(invoice);
        const statusClass = paymentStatus === "Paid" ? "paid" : paymentStatus === "Partial" ? "partial" : "pending";
        return `
            <tr>
                <td data-label="Invoice No."><strong>${escapeHtml(invoice.invoice_number)}</strong></td>
                <td data-label="Date">${escapeHtml(invoice.invoice_date)}</td>
                <td data-label="Type">${escapeHtml(invoice.invoice_type)}</td>
                <td data-label="Company">${escapeHtml(invoice.company_name || "-")}</td>
                <td data-label="Student">${escapeHtml(studentSummary(invoice.student_name))}</td>
                <td data-label="Class">${escapeHtml(invoice.course_name)}</td>
                <td data-label="Status"><span class="status-pill ${statusClass}">${escapeHtml(paymentStatus)}</span></td>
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
                    <p class="eyebrow">Invoice studio</p>
                    <h1 id="page-title">Simple invoices.<br>Ready to print.</h1>
                    <p class="hero-text">Create, save, collect payments, and print invoices from any approved device.</p>
                </div>
                <div class="hero-meta" aria-label="Application information">
                    <div><span>Next invoice</span><strong>${escapeHtml(next.invoice_number)}</strong></div>
                    <div><span>Storage</span><strong>Cloud database</strong></div>
                </div>
            </section>

            <section class="form-card" aria-labelledby="form-title">
                <div class="card-heading">
                    <div><p class="eyebrow">Invoice details</p><h2 id="form-title">Create invoice</h2></div>
                    <span class="step-badge">Cloud saved</span>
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
                            <label><span>Amount received now (INR)</span><input type="number" name="amount_paid_now" min="0" step="0.01" value="0" data-amount-paid inputmode="decimal" required></label>
                        </div>
                        <div class="payment-summary">
                            <span>Payment status</span>
                            <strong data-payment-status-preview>Not Paid</strong>
                            <small data-balance-preview>Balance: Rs. 0.00</small>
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
                    <p class="section-text">The latest 10 invoices saved securely online.</p>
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
    refreshAdminRequestCount();
    refreshDashboardAlertCount();
    document.querySelector("[data-logout]")?.addEventListener("click", () => {
        supabase.auth.signOut();
        renderAuth("login");
    });
}

async function refreshAdminRequestCount() {
    const link = document.querySelector("[data-admin-link]");
    if (!link || state.profile?.role !== "admin") return;
    const { count, error } = await supabase
        .from("profiles")
        .select("id", { count: "exact", head: true })
        .eq("status", "pending");
    if (error) return;
    link.textContent = count ? `Users (${count})` : "Users";
}

function refreshDashboardAlertCount() {
    const link = document.querySelector("[data-dashboard-link]");
    if (!link) return;
    const count = state.invoices.filter((invoice) => invoiceTotals(invoice).balance > 0).length;
    link.textContent = count ? `Dashboard (${count})` : "Dashboard";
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
    const paidInput = form.querySelector("[data-amount-paid]");
    const paid = Number(paidInput?.value || 0);
    const status = paid >= total && total > 0 ? "Paid" : paid > 0 ? "Partial" : "Not Paid";
    const preview = form.querySelector("[data-payment-status-preview]");
    const balance = form.querySelector("[data-balance-preview]");
    if (preview) {
        preview.textContent = status;
        preview.dataset.status = status.toLowerCase().replace(" ", "-");
    }
    if (balance) balance.textContent = `Balance: Rs. ${formatCurrency(Math.max(total - paid, 0))}`;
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
    const paymentStatus = "Not Paid";
    const rawAmountPaid = String(data.get("amount_paid_now") || "0");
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
        const amountPaidNow = Number(rawAmountPaid);
        if (!Number.isFinite(amountPaidNow) || amountPaidNow < 0) {
            throw new Error("Amount received must be zero or greater.");
        }
        if (amountPaidNow > total) {
            throw new Error("Amount received cannot be greater than the invoice total.");
        }
        const finalPaymentStatus = amountPaidNow >= total
            ? "Paid"
            : amountPaidNow > 0
                ? "Partial"
                : "Not Paid";
        const next = nextInvoiceData();
        companyMobile = invoiceType === "Company" ? normalizeMobile(companyMobile) : "";
        studentMobile = invoiceType === "Student" ? normalizeMobile(studentMobile) : "";

        const invoice = {
            ...next,
            invoice_date: formatDate(invoiceDateRaw),
            invoice_date_iso: invoiceDateRaw,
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
            payment_status: finalPaymentStatus,
            class_start_date: formatDate(classStartDateRaw),
            fees: total.toFixed(2),
            paid_amount: amountPaidNow.toFixed(2),
            balance_amount: (total - amountPaidNow).toFixed(2),
            amount_words: amountToWords(total),
            created_at: new Date().toISOString().replace(/\.\d{3}Z$/, ""),
            items,
            payments: amountPaidNow > 0 ? [{
                amount: amountPaidNow.toFixed(2),
                payment_date: todayIso(),
                payment_method: paymentMethod,
                note: "Initial payment"
            }] : []
        };

        const databaseId = await saveInvoice(invoice);
        invoice.database_id = databaseId;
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
        if (event.target.matches("[data-fee-input], [data-amount-paid]")) updateTotals(form);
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

function invoiceTotals(invoice) {
    const total = Number(invoice.fees || 0);
    const fallbackPaid = invoice.payment_status === "Paid"
        ? total
        : invoice.payment_status === "Partial"
            ? Number(invoice.paid_amount || 0)
            : 0;
    const paid = invoice.paid_amount == null
        ? fallbackPaid
        : Number(invoice.paid_amount);
    return {
        total,
        paid: Math.min(Math.max(paid, 0), total),
        balance: Math.max(total - Math.min(Math.max(paid, 0), total), 0)
    };
}

function getPaymentStatus(invoice) {
    const { total, paid } = invoiceTotals(invoice);
    if (total > 0 && paid >= total) return "Paid";
    if (paid > 0) return "Partial";
    return "Not Paid";
}

function paymentProgress(invoice) {
    const { total, paid } = invoiceTotals(invoice);
    return total > 0 ? Math.min(Math.round((paid / total) * 100), 100) : 0;
}

function invoiceDateIso(invoice) {
    if (/^\d{4}-\d{2}-\d{2}$/.test(invoice.invoice_date_iso || "")) {
        return invoice.invoice_date_iso;
    }
    const parsed = new Date(invoice.invoice_date);
    return Number.isNaN(parsed.getTime()) ? "" : parsed.toISOString().slice(0, 10);
}

async function addPayment(invoice, amount, paymentDate, paymentMethod, note) {
    const totals = invoiceTotals(invoice);
    if (!Number.isFinite(amount) || amount <= 0) throw new Error("Payment amount must be greater than zero.");
    if (amount > totals.balance) throw new Error(`Payment cannot exceed the balance of Rs. ${formatCurrency(totals.balance)}.`);

    const paid = totals.paid + amount;
    const updated = {
        ...invoice,
        paid_amount: paid.toFixed(2),
        balance_amount: (totals.total - paid).toFixed(2),
        payment_status: paid >= totals.total ? "Paid" : "Partial",
        payments: [
            ...(invoice.payments || []),
            {
                amount: amount.toFixed(2),
                payment_date: paymentDate,
                payment_method: paymentMethod,
                note: note.trim()
            }
        ]
    };
    const { error } = await supabase
        .from("invoices")
        .update({ data: updated })
        .eq("id", invoice.database_id)
        .eq("owner_id", state.user.id);
    if (error) throw error;

    const index = state.invoices.findIndex((item) => item.invoice_number === invoice.invoice_number);
    if (index >= 0) state.invoices[index] = updated;
    return updated;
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
    const totals = invoiceTotals(invoice);
    const paymentStatus = getPaymentStatus(invoice);
    const paymentHistory = (invoice.payments || []).slice().reverse().map((payment) => `
        <tr>
            <td>${escapeHtml(payment.payment_date)}</td>
            <td>${escapeHtml(payment.payment_method || "-")}</td>
            <td>${escapeHtml(payment.note || "-")}</td>
            <td>Rs. ${formatCurrency(payment.amount)}</td>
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
                            <p><strong>Fees Status:</strong> ${escapeHtml(paymentStatus)}</p>
                            <p><strong>Received:</strong> Rs. ${formatCurrency(totals.paid)}</p>
                            <p><strong>Balance:</strong> Rs. ${formatCurrency(totals.balance)}</p>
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
                <section class="payment-receipt-card">
                    <div>
                        <p class="eyebrow">Payment progress</p>
                        <h2>${escapeHtml(paymentStatus)} · ${paymentProgress(invoice)}%</h2>
                        <p class="muted">Rs. ${formatCurrency(totals.paid)} received of Rs. ${formatCurrency(totals.total)}</p>
                    </div>
                    <div class="payment-progress" aria-label="${paymentProgress(invoice)} percent paid"><span style="width:${paymentProgress(invoice)}%"></span></div>
                    ${totals.balance > 0 ? `<strong class="balance-alert">Balance due: Rs. ${formatCurrency(totals.balance)}</strong>` : '<strong class="paid-complete">Payment complete</strong>'}
                </section>
                ${paymentHistory ? `
                    <section class="invoice-table-wrap">
                        <h2>Payment history</h2>
                        <table class="invoice-table">
                            <thead><tr><th>Date</th><th>Method</th><th>Note</th><th>Received</th></tr></thead>
                            <tbody>${paymentHistory}</tbody>
                        </table>
                    </section>
                ` : ""}
                ${totals.balance > 0 ? `
                    <section class="record-payment-card no-print">
                        <div><p class="eyebrow">Collect payment</p><h2>Record fee received</h2><p class="muted">Maximum receivable: Rs. ${formatCurrency(totals.balance)}</p></div>
                        <div class="flash error is-hidden" role="alert" data-payment-error></div>
                        <form class="record-payment-form" data-payment-form>
                            <label><span>Amount received</span><input type="number" name="payment_amount" min="0.01" max="${totals.balance.toFixed(2)}" step="0.01" required inputmode="decimal"></label>
                            <label><span>Payment date</span><input type="date" name="payment_date" value="${todayIso()}" required></label>
                            <label><span>Method</span><select name="payment_method" required>${option("UPI", "UPI")}${option("Cash", "UPI")}${option("Account Transfer", "UPI")}</select></label>
                            <label class="full-width"><span>Note <small>Optional</small></span><input type="text" name="payment_note" placeholder="Second installment, receipt details..."></label>
                            <button type="submit" class="submit-button">Save payment</button>
                        </form>
                    </section>
                ` : ""}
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
    const paymentForm = document.querySelector("[data-payment-form]");
    paymentForm?.addEventListener("submit", async (event) => {
        event.preventDefault();
        const data = new FormData(paymentForm);
        const errorElement = document.querySelector("[data-payment-error]");
        errorElement.classList.add("is-hidden");
        try {
            const updated = await addPayment(
                invoice,
                Number(data.get("payment_amount")),
                String(data.get("payment_date")),
                String(data.get("payment_method")),
                String(data.get("payment_note") || "")
            );
            renderInvoice(updated);
        } catch (error) {
            errorElement.textContent = error instanceof Error ? error.message : "Unable to save payment.";
            errorElement.classList.remove("is-hidden");
        }
    });
}

async function renderAdmin() {
    document.body.className = "page-shell";
    document.getElementById("app").innerHTML = `
        ${appHeader()}
        <main class="layout admin-layout">
            <section class="page-intro admin-intro">
                <div>
                    <p class="eyebrow">Administrator</p>
                    <h1>User access requests</h1>
                    <p class="hero-text">Approve, reject, or remove application access. Deleted users remain unable to sign in.</p>
                </div>
                <a class="button secondary" href="#">Back to invoices</a>
            </section>
            <section class="history-card">
                <div class="section-heading">
                    <div><p class="eyebrow">Registration requests</p><h2>Accounts</h2></div>
                    <span class="step-badge" data-request-summary>Loading...</span>
                </div>
                <div class="flash error is-hidden" role="alert" data-admin-error></div>
                <div class="admin-users" data-admin-users><p class="muted">Loading users...</p></div>
            </section>
        </main>
    `;

    document.querySelector("[data-logout]")?.addEventListener("click", () => supabase.auth.signOut());
    try {
        const { data, error } = await supabase
            .from("profiles")
            .select("id, email, mobile, date_of_birth, role, status, requested_at, reviewed_at")
            .order("requested_at", { ascending: false });
        if (error) throw error;
        renderAdminUsers(data || []);
    } catch (error) {
        const element = document.querySelector("[data-admin-error]");
        element.textContent = error instanceof Error ? error.message : "Unable to load users.";
        element.classList.remove("is-hidden");
    }
}

function renderAdminUsers(profiles) {
    const pendingCount = profiles.filter((profile) => profile.status === "pending").length;
    document.querySelector("[data-request-summary]").textContent = `${pendingCount} pending`;
    const container = document.querySelector("[data-admin-users]");
    container.innerHTML = profiles.map((profile) => {
        const canApprove = profile.status !== "approved" && profile.role !== "admin";
        const canReject = !["rejected", "deleted"].includes(profile.status) && profile.role !== "admin";
        const canDelete = profile.role !== "admin";
        return `
            <article class="admin-user-card">
                <div>
                    <span class="status-pill ${profile.status}">${escapeHtml(profile.status)}</span>
                    <h3>${escapeHtml(profile.email)}</h3>
                    <dl class="admin-user-details">
                        <div><dt>Mobile</dt><dd>${escapeHtml(profile.mobile || "-")}</dd></div>
                        <div><dt>Date of birth</dt><dd>${escapeHtml(profile.date_of_birth || "-")}</dd></div>
                        <div><dt>Role</dt><dd>${escapeHtml(profile.role)}</dd></div>
                        <div><dt>Requested</dt><dd>${escapeHtml(formatDateTime(profile.requested_at))}</dd></div>
                    </dl>
                </div>
                <div class="admin-user-actions">
                    ${canApprove ? `<button type="button" class="button" data-admin-action="approved" data-user-id="${profile.id}">Approve</button>` : ""}
                    ${canReject ? `<button type="button" class="button secondary" data-admin-action="rejected" data-user-id="${profile.id}">Reject</button>` : ""}
                    ${canDelete ? `<button type="button" class="remove-row-button" data-admin-action="delete" data-user-id="${profile.id}">Delete</button>` : ""}
                </div>
            </article>
        `;
    }).join("");

    container.querySelectorAll("[data-admin-action]").forEach((button) => {
        button.addEventListener("click", () => updateUserAccess(button.dataset.userId, button.dataset.adminAction));
    });
}

async function updateUserAccess(userId, action) {
    const errorElement = document.querySelector("[data-admin-error]");
    errorElement.classList.add("is-hidden");
    try {
        if (action === "delete") {
            if (!window.confirm("Delete this registration? The account will no longer be able to access the application.")) return;
            const { error } = await supabase.from("profiles").delete().eq("id", userId).neq("role", "admin");
            if (error) throw error;
        } else {
            const { error } = await supabase
                .from("profiles")
                .update({
                    status: action,
                    reviewed_at: new Date().toISOString(),
                    reviewed_by: state.user.id
                })
                .eq("id", userId)
                .neq("role", "admin");
            if (error) throw error;
        }
        await renderAdmin();
    } catch (error) {
        errorElement.textContent = error instanceof Error ? error.message : "Unable to update this account.";
        errorElement.classList.remove("is-hidden");
    }
}

function invoiceEntityRows(invoice) {
    const totals = invoiceTotals(invoice);
    const students = splitStudentNames(invoice.student_name);
    if (invoice.invoice_type === "Company") {
        const paymentRatio = totals.total > 0 ? totals.paid / totals.total : 0;
        return [{
            type: "Company",
            name: invoice.company_name || "Unnamed company",
            total: totals.total,
            paid: totals.paid,
            balance: totals.balance,
            students
        }, ...invoiceItems(invoice).map((item) => {
            const itemTotal = Number(item.fee || 0);
            const itemPaid = itemTotal * paymentRatio;
            return {
                type: "Student",
                name: item.student_name || "Unnamed student",
                total: itemTotal,
                paid: itemPaid,
                balance: Math.max(itemTotal - itemPaid, 0),
                students: [item.student_name]
            };
        })];
    }

    const item = invoiceItems(invoice)[0] || { student_name: students[0] || "Unnamed student" };
    return [{
        type: "Student",
        name: item.student_name || "Unnamed student",
        total: totals.total,
        paid: totals.paid,
        balance: totals.balance,
        students: [item.student_name]
    }];
}

function monthNames() {
    return ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
}

function dashboardInvoices(year, month = "") {
    return state.invoices.filter((invoice) => {
        const isoDate = invoiceDateIso(invoice);
        if (!isoDate) return false;
        const [invoiceYear, invoiceMonth] = isoDate.split("-").map(Number);
        return invoiceYear === Number(year) && (month === "" || invoiceMonth === Number(month));
    });
}

function aggregateDashboard(invoices, grouping) {
    const groups = new Map();
    invoices.forEach((invoice) => {
        invoiceEntityRows(invoice).forEach((entity) => {
            if (grouping !== "All" && entity.type !== grouping) return;
            const key = `${entity.type}:${entity.name.toLowerCase().trim()}`;
            const current = groups.get(key) || {
                ...entity,
                invoice_count: 0,
                total: 0,
                paid: 0,
                balance: 0
            };
            current.invoice_count += 1;
            current.total += entity.total;
            current.paid += entity.paid;
            current.balance += entity.balance;
            groups.set(key, current);
        });
    });
    return [...groups.values()].sort((left, right) => right.balance - left.balance || right.total - left.total);
}

function dashboardTotals(invoices) {
    return invoices.reduce((result, invoice) => {
        const totals = invoiceTotals(invoice);
        result.total += totals.total;
        result.paid += totals.paid;
        result.balance += totals.balance;
        return result;
    }, { total: 0, paid: 0, balance: 0 });
}

function renderDashboard() {
    document.body.className = "page-shell";
    const currentYear = new Date().getFullYear();
    const availableYears = [...new Set(state.invoices.map((invoice) => Number(invoiceDateIso(invoice).slice(0, 4))).filter(Boolean))];
    if (!availableYears.includes(currentYear)) availableYears.push(currentYear);
    availableYears.sort((left, right) => right - left);
    const yearOptions = availableYears.map((year) => option(String(year), String(currentYear))).join("");
    const monthOptions = `<option value="">Full year</option>${monthNames().map((month, index) => option(String(index + 1).padStart(2, "0"), "", month)).join("")}`;

    document.getElementById("app").innerHTML = `
        ${appHeader()}
        <main class="layout dashboard-layout">
            <section class="page-intro dashboard-intro">
                <div>
                    <p class="eyebrow">Fees intelligence</p>
                    <h1>Collection dashboard</h1>
                    <p class="hero-text">Review student and company collections, monthly performance, yearly reports, and unpaid balances.</p>
                </div>
                <a class="button secondary" href="#">Back to invoices</a>
            </section>

            <section class="dashboard-filters history-card">
                <div class="section-heading">
                    <div><p class="eyebrow">Report period</p><h2>Monthly &amp; yearly report</h2></div>
                    <button type="button" class="button secondary print-report-button" data-print-report>Print report</button>
                </div>
                <div class="field-grid dashboard-filter-grid">
                    <label><span>Year</span><select data-report-year>${yearOptions}</select></label>
                    <label><span>Month</span><select data-report-month>${monthOptions}</select></label>
                    <label><span>Group by</span><select data-report-group>${option("All", "All")}${option("Student", "All")}${option("Company", "All")}</select></label>
                    <label><span>Find student/company</span><input type="search" data-report-search placeholder="Search a name..." autocomplete="off"></label>
                </div>
            </section>

            <section class="dashboard-summary" aria-label="Collection summary" data-dashboard-summary></section>
            <section class="history-card dashboard-alerts">
                <div class="section-heading">
                    <div><p class="eyebrow">Action required</p><h2>Outstanding fees</h2></div>
                    <span class="step-badge danger-badge" data-outstanding-count>0 outstanding</span>
                </div>
                <div class="outstanding-list" data-outstanding-list></div>
            </section>

            <section class="history-card dashboard-chart-card">
                <div class="section-heading"><div><p class="eyebrow">Year overview</p><h2>Monthly collection</h2></div></div>
                <div class="monthly-chart" data-monthly-chart></div>
            </section>

            <section class="history-card">
                <div class="section-heading">
                    <div><p class="eyebrow">Entity performance</p><h2>Student &amp; company analytics</h2></div>
                </div>
                <div class="entity-grid" data-entity-grid></div>
            </section>
        </main>
    `;

    bindDashboardEvents();
    refreshDashboard();
    document.querySelector("[data-logout]")?.addEventListener("click", () => supabase.auth.signOut());
}

function bindDashboardEvents() {
    const controls = document.querySelectorAll("[data-report-year], [data-report-month], [data-report-group]");
    controls.forEach((control) => control.addEventListener("change", refreshDashboard));
    document.querySelector("[data-report-search]").addEventListener("input", refreshDashboard);
    document.querySelector("[data-print-report]").addEventListener("click", () => window.print());
}

function refreshDashboard() {
    const year = document.querySelector("[data-report-year]").value;
    const month = document.querySelector("[data-report-month]").value;
    const grouping = document.querySelector("[data-report-group]").value;
    const search = document.querySelector("[data-report-search]").value.trim().toLowerCase();
    const invoices = dashboardInvoices(year, month);
    const totals = dashboardTotals(invoices);
    const entities = aggregateDashboard(invoices, grouping).filter((entity) => entity.name.toLowerCase().includes(search));

    document.querySelector("[data-dashboard-summary]").innerHTML = `
        <article class="dashboard-stat"><span>Total fees</span><strong>Rs. ${formatCurrency(totals.total)}</strong><small>${invoices.length} invoices</small></article>
        <article class="dashboard-stat collected"><span>Collected</span><strong>Rs. ${formatCurrency(totals.paid)}</strong><small>${totals.total ? Math.round((totals.paid / totals.total) * 100) : 0}% collected</small></article>
        <article class="dashboard-stat outstanding"><span>Outstanding</span><strong>Rs. ${formatCurrency(totals.balance)}</strong><small>${invoices.filter((invoice) => invoiceTotals(invoice).balance > 0).length} invoices pending</small></article>
        <article class="dashboard-stat"><span>Students & companies</span><strong>${new Set(invoices.flatMap((invoice) => invoiceEntityRows(invoice).map((entity) => `${entity.type}:${entity.name.toLowerCase()}`))).size}</strong><small>Active in report</small></article>
    `;

    const outstanding = invoices
        .filter((invoice) => invoiceTotals(invoice).balance > 0)
        .filter((invoice) => !search || invoiceEntityRows(invoice).some((entity) => entity.name.toLowerCase().includes(search)))
        .sort((left, right) => invoiceTotals(right).balance - invoiceTotals(left).balance);
    document.querySelector("[data-outstanding-count]").textContent = `${outstanding.length} outstanding`;
    document.querySelector("[data-outstanding-list]").innerHTML = outstanding.length
        ? outstanding.map((invoice) => {
            const totalsForInvoice = invoiceTotals(invoice);
            const label = invoice.invoice_type === "Company" ? invoice.company_name : studentSummary(invoice.student_name);
            return `
                <a class="outstanding-item" href="#invoice/${encodeURIComponent(invoice.invoice_number)}">
                    <span class="outstanding-status">${escapeHtml(getPaymentStatus(invoice))}</span>
                    <span><strong>${escapeHtml(label || "Unnamed")}</strong><small>${escapeHtml(invoice.invoice_number)} · ${escapeHtml(invoice.course_name)}</small></span>
                    <span class="outstanding-amount"><strong>Rs. ${formatCurrency(totalsForInvoice.balance)}</strong><small>of Rs. ${formatCurrency(totalsForInvoice.total)} due</small></span>
                    <span aria-hidden="true">→</span>
                </a>
            `;
        }).join("")
        : '<div class="empty-state">No outstanding fees for this period.</div>';

    const yearlyInvoices = dashboardInvoices(year);
    const monthly = monthNames().map((label, index) => {
        const monthlyInvoices = yearlyInvoices.filter((invoice) => Number(invoiceDateIso(invoice).slice(5, 7)) === index + 1);
        const totalsForMonth = dashboardTotals(monthlyInvoices);
        return { label, ...totalsForMonth };
    });
    const maxAmount = Math.max(...monthly.map((entry) => entry.paid), 1);
    document.querySelector("[data-monthly-chart]").innerHTML = monthly.map((entry) => `
        <div class="chart-column" title="${escapeHtml(entry.label)}: Rs. ${formatCurrency(entry.paid)} collected">
            <div class="chart-value">Rs. ${formatCurrency(entry.paid)}</div>
            <div class="chart-track"><span style="height:${Math.max((entry.paid / maxAmount) * 100, entry.paid ? 4 : 0)}%"></span></div>
            <strong>${entry.label}</strong>
        </div>
    `).join("");

    document.querySelector("[data-entity-grid]").innerHTML = entities.length
        ? entities.map((entity) => `
            <article class="entity-report-card">
                <div class="entity-report-heading"><span class="status-pill">${escapeHtml(entity.type)}</span><h3>${escapeHtml(entity.name)}</h3></div>
                <p class="muted">${entity.invoice_count} invoice${entity.invoice_count === 1 ? "" : "s"}</p>
                <dl>
                    <div><dt>Total fees</dt><dd>Rs. ${formatCurrency(entity.total)}</dd></div>
                    <div><dt>Collected</dt><dd class="collected-text">Rs. ${formatCurrency(entity.paid)}</dd></div>
                    <div><dt>Outstanding</dt><dd class="${entity.balance > 0 ? "outstanding-text" : ""}">Rs. ${formatCurrency(entity.balance)}</dd></div>
                </dl>
                <div class="payment-progress"><span style="width:${entity.total ? Math.round((entity.paid / entity.total) * 100) : 0}%"></span></div>
            </article>
        `).join("")
        : '<div class="empty-state">No matching student or company data for this report.</div>';
}

function formatDateTime(value) {
    if (!value) return "-";
    return new Intl.DateTimeFormat("en-IN", {
        dateStyle: "medium",
        timeStyle: "short"
    }).format(new Date(value));
}

function route() {
    if (!state.user || !state.profile || state.profile.status !== "approved") {
        renderAuth("login");
        return;
    }
    if (location.hash === "#admin" && state.profile.role === "admin") {
        renderAdmin();
        return;
    }
    if (location.hash === "#dashboard") {
        renderDashboard();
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
        const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
        if (sessionError) throw sessionError;
        state.user = sessionData.session?.user || null;
        if (!state.user) {
            renderAuth("login");
            return;
        }

        const { data: profile, error: profileError } = await supabase
            .from("profiles")
            .select("id, email, mobile, date_of_birth, role, status, requested_at, reviewed_at")
            .eq("id", state.user.id)
            .maybeSingle();
        if (profileError) throw profileError;
        state.profile = profile;

        if (!profile) {
            await supabase.auth.signOut();
            state.user = null;
            renderAuth("login", "This account was removed by the administrator.");
            return;
        }
        if (profile.status !== "approved") {
            await supabase.auth.signOut();
            state.user = null;
            const statusMessage = profile.status === "pending"
                ? "Your registration is waiting for admin approval."
                : `Your account is ${profile.status}. Contact the administrator.`;
            renderAuth("login", statusMessage);
            return;
        }

        state.invoices = await loadInvoices();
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

async function updateRecoveredPassword(event) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const password = String(data.get("new_password") || "");
    try {
        if (password.length < 8) throw new Error("Password must be at least 8 characters.");
        if (String(data.get("confirm_password") || "") !== password) throw new Error("Passwords do not match.");
        const { error } = await supabase.auth.updateUser({ password });
        if (error) throw error;
        await supabase.auth.signOut();
        renderAuth("login", "Password updated. Log in with your new password.");
    } catch (error) {
        showAuthError(error instanceof Error ? error.message : "Unable to update the password.");
    }
}

function renderPasswordUpdate() {
    document.body.className = "page-shell auth-page";
    document.getElementById("app").innerHTML = `
        <main class="auth-shell">
            <section class="auth-card" aria-labelledby="auth-title">
                <span class="brand-mark" aria-hidden="true">AG</span>
                <p class="eyebrow">Password recovery</p>
                <h1 id="auth-title">Choose a new password</h1>
                <p class="muted">Your recovery email link is valid. Set the new password below.</p>
                <div class="flash error is-hidden" role="alert" data-auth-error></div>
                <form class="auth-form" data-auth-form>
                    <label><span>New password</span><input type="password" name="new_password" minlength="8" autocomplete="new-password" required></label>
                    <label><span>Confirm new password</span><input type="password" name="confirm_password" minlength="8" autocomplete="new-password" required></label>
                    <button type="submit" class="submit-button">Update password</button>
                </form>
            </section>
        </main>
    `;
    document.querySelector("[data-auth-form]").addEventListener("submit", updateRecoveredPassword);
}

function renderAuth(mode, notice = "") {
    document.body.className = "page-shell auth-page";
    const title = mode === "register"
        ? "Create your account"
        : mode === "reset"
            ? "Reset your password"
            : mode === "confirmation"
                ? "Check your email"
            : "Welcome back";
    const description = mode === "register"
        ? "Request account access. Mobile number and date of birth are used with email for password recovery."
        : mode === "reset"
            ? "Enter your email, mobile number, and date of birth. A secure password-reset link will be sent to your email."
            : mode === "confirmation"
                ? "Follow the secure email link to continue."
            : "Log in to access your securely saved online invoices.";
    const formFields = mode === "register"
        ? `
            <label><span>Email / Login ID</span><input type="email" name="email" autocomplete="email" required></label>
            <label><span>Mobile number</span><input type="tel" name="mobile" inputmode="tel" maxlength="14" autocomplete="tel" placeholder="9876543210" required></label>
            <label><span>Date of birth</span><input type="date" name="date_of_birth" autocomplete="bday" required></label>
            <label><span>Password</span><input type="password" name="password" minlength="8" autocomplete="new-password" required></label>
            <label><span>Confirm password</span><input type="password" name="confirm_password" minlength="8" autocomplete="new-password" required></label>
        `
        : mode === "reset"
            ? `
                <label><span>Email / Login ID</span><input type="email" name="email" autocomplete="email" required></label>
                <label><span>Mobile number</span><input type="tel" name="mobile" inputmode="tel" maxlength="14" autocomplete="tel" placeholder="9876543210" required></label>
                <label><span>Date of birth</span><input type="date" name="date_of_birth" autocomplete="bday" required></label>
            `
            : mode === "confirmation"
                ? ""
            : `
                <label><span>Email / Login ID</span><input type="email" name="email" autocomplete="email" required></label>
                <label><span>Password</span><input type="password" name="password" autocomplete="current-password" required></label>
            `;
    const submitText = mode === "register" ? "Request registration" : mode === "reset" ? "Send reset link" : "Log in";
    const links = mode === "register"
        ? '<button type="button" class="text-button" data-auth-mode="login">Already registered? Log in</button>'
        : mode === "confirmation"
            ? '<button type="button" class="text-button" data-auth-mode="login">Back to login</button>'
        : mode === "reset"
            ? '<button type="button" class="text-button" data-auth-mode="login">Back to login</button>'
            : '<button type="button" class="text-button" data-auth-mode="reset">Forgot password?</button> <button type="button" class="text-button" data-auth-mode="register">Request access</button>';

    document.getElementById("app").innerHTML = `
        <main class="auth-shell">
            <section class="auth-card" aria-labelledby="auth-title">
                <span class="brand-mark" aria-hidden="true">AG</span>
                <p class="eyebrow">Secure shared access</p>
                <h1 id="auth-title">${title}</h1>
                <p class="muted">${description}</p>
                ${notice ? `<div class="flash success">${escapeHtml(notice)}</div>` : ""}
                <div class="flash error is-hidden" role="alert" data-auth-error></div>
                ${mode === "confirmation" ? "" : `<form class="auth-form" data-auth-form>
                    ${formFields}
                    <button type="submit" class="submit-button">${submitText}</button>
                </form>`}
                <div class="auth-links">${links}</div>
                <p class="auth-note">Accounts are approved by the administrator. Invoices are securely stored online for the approved user.</p>
            </section>
        </main>
    `;

    const form = document.querySelector("[data-auth-form]");
    if (form && mode === "register") form.addEventListener("submit", registerAccount);
    else if (form && mode === "reset") form.addEventListener("submit", resetPassword);
    else if (form) form.addEventListener("submit", login);

    document.querySelectorAll("[data-auth-mode]").forEach((button) => {
        button.addEventListener("click", () => renderAuth(button.dataset.authMode));
    });
}

window.addEventListener("hashchange", route);
supabase.auth.onAuthStateChange((event) => {
    if (event === "PASSWORD_RECOVERY") {
        renderPasswordUpdate();
    } else if (event === "SIGNED_IN") {
        openApplication();
    } else if (event === "SIGNED_OUT") {
        state.user = null;
        state.profile = null;
        renderAuth("login");
    }
});
openApplication();

if ("serviceWorker" in navigator && location.protocol !== "file:") {
    window.addEventListener("load", () => {
        navigator.serviceWorker.register("./sw.js").catch((error) => {
            console.warn("Offline app setup was unavailable.", error);
        });
    });
}
