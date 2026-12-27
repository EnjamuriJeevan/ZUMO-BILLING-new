// ==========================================
// ZUMO ENTERPRICES BILLING SYSTEM
// Supabase + Login + Multiple Brands
// ==========================================

const SUPABASE_URL = "https://qzudgmzjeeryhubaaysk.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_zRvb3mCY0u9p6F1Sp1k6tw_pdjt_R_V";

const supabaseClient = window.supabase.createClient(
    SUPABASE_URL,
    SUPABASE_PUBLISHABLE_KEY
);

let products = [];
let selectedItems = [];
let editingProductId = null;
let currentUser = null;
let selectedBrandId = null;
let selectedBrandName = "";
let billSaving = false;
let handledUserId = null;

// ==========================================
// PAGE LOAD
// ==========================================

document.addEventListener("DOMContentLoaded", async function () {

    document.getElementById("loginForm").addEventListener("submit", login);
    document.getElementById("logoutButton").addEventListener("click", logout);

    document.getElementById("productSearch").addEventListener("input", function () {
        displayProducts(this.value);
    });

    document.getElementById("addProductButton").addEventListener("click", openAddProductModal);
    document.getElementById("confirmProductButton").addEventListener("click", saveProduct);
    document.getElementById("cancelProductButton").addEventListener("click", closeProductModal);

    document.getElementById("gstRate").addEventListener("input", calculateBill);
    document.getElementById("saveBillButton").addEventListener("click", saveBill);
    document.getElementById("printBillButton").addEventListener("click", printBill);
    document.getElementById("newBillButton").addEventListener("click", newBill);
    document.getElementById("clearHistoryButton").addEventListener("click", clearHistory);

    // Brand buttons
    document.getElementById("addBrandButton").addEventListener("click", function () {
        document.getElementById("addBrandForm").style.display = "block";
        document.getElementById("newBrandName").focus();
    });

    document.getElementById("saveBrandButton").addEventListener("click", addNewBrand);

    document.getElementById("cancelBrandButton").addEventListener("click", function () {
        document.getElementById("addBrandForm").style.display = "none";
        document.getElementById("newBrandName").value = "";
        document.getElementById("brandMessage").textContent = "";
    });

    document.getElementById("backToBrandsButton").addEventListener("click", backToBrands);

    // Auth changes
    supabaseClient.auth.onAuthStateChange(function (_event, session) {
        setTimeout(function () {
            if (session) {
                handleAuthenticatedUser(session.user);
            } else {
                currentUser = null;
                handledUserId = null;
                selectedBrandId = null;
                selectedBrandName = "";
                showLoginScreen();
            }
        }, 0);
    });

    const { data, error } = await supabaseClient.auth.getSession();

    if (error) {
        showLoginMessage(error.message);
        return;
    }

    if (data.session) {
        handleAuthenticatedUser(data.session.user);
    } else {
        showLoginScreen();
    }
});

// ==========================================
// LOGIN + AUTHENTICATION
// ==========================================

function showLoginScreen() {
    document.getElementById("loginScreen").style.display = "flex";
    document.getElementById("brandScreen").style.display = "none";
    document.getElementById("billingApp").style.display = "none";
}

function showLoginMessage(message) {
    document.getElementById("loginMessage").textContent = message || "";
}

async function login(event) {
    event.preventDefault();

    const button = document.getElementById("loginButton");
    const email = document.getElementById("loginEmail").value.trim();
    const password = document.getElementById("loginPassword").value;

    button.disabled = true;
    button.textContent = "Logging in...";
    showLoginMessage("");

    const { data, error } = await supabaseClient.auth.signInWithPassword({
        email,
        password
    });

    button.disabled = false;
    button.textContent = "Login";

    if (error) {
        showLoginMessage(error.message);
        return;
    }

    handleAuthenticatedUser(data.user);
}

function handleAuthenticatedUser(user) {
    if (!user) return;

    currentUser = user;

    if (handledUserId === user.id) return;

    handledUserId = user.id;
    showBrandSelection();
}

async function logout() {
    const { error } = await supabaseClient.auth.signOut();

    if (error) {
        alert("Logout failed: " + error.message);
    }
}

// ==========================================
// BRAND SELECTION
// ==========================================

async function showBrandSelection() {
    document.getElementById("loginScreen").style.display = "none";
    document.getElementById("brandScreen").style.display = "flex";
    document.getElementById("billingApp").style.display = "none";

    selectedBrandId = null;
    selectedBrandName = "";

    document.getElementById("addBrandForm").style.display = "none";
    document.getElementById("brandMessage").textContent = "";

    await loadBrands();
}

async function loadBrands() {
    const brandList = document.getElementById("brandList");

    brandList.innerHTML = "<p>Loading brands...</p>";

    const { data, error } = await supabaseClient
        .from("brands")
        .select("id, name")
        .order("name", { ascending: true });

    if (error) {
        brandList.innerHTML = "<p>Could not load brands: " + error.message + "</p>";
        return;
    }

    displayBrands(data || []);
}

function displayBrands(brands) {
    const brandList = document.getElementById("brandList");
    brandList.innerHTML = "";

    if (brands.length === 0) {
        brandList.innerHTML = "<p>No brands found. Add your first brand.</p>";
        return;
    }

    brands.forEach(function (brand) {
        const button = document.createElement("button");

        button.className = "brand-card";
        button.textContent = brand.name;

        button.addEventListener("click", function () {
            selectBrand(brand.id, brand.name);
        });

        brandList.appendChild(button);
    });
}

async function addNewBrand() {
    const name = document.getElementById("newBrandName").value.trim();

    if (!name) {
        document.getElementById("brandMessage").textContent = "Please enter a brand name.";
        return;
    }

    const button = document.getElementById("saveBrandButton");
    button.disabled = true;
    button.textContent = "Saving...";

    const { error } = await supabaseClient
        .from("brands")
        .insert({ name });

    button.disabled = false;
    button.textContent = "Save Brand";

    if (error) {
        document.getElementById("brandMessage").textContent =
            "Could not add brand: " + error.message;
        return;
    }

    document.getElementById("newBrandName").value = "";
    document.getElementById("addBrandForm").style.display = "none";
    document.getElementById("brandMessage").textContent = "Brand added successfully.";

    await loadBrands();
}

async function selectBrand(brandId, brandName) {
    selectedBrandId = Number(brandId);
    selectedBrandName = brandName;

    await showBillingApp();
}

async function backToBrands() {
    if (selectedItems.length > 0) {
        if (!confirm("Your current unsaved bill will be cleared. Continue?")) {
            return;
        }
    }

    selectedItems = [];
    products = [];

    await showBrandSelection();
}

// ==========================================
// SHOW BILLING PAGE FOR SELECTED BRAND
// ==========================================

async function showBillingApp() {
    if (!selectedBrandId) {
        await showBrandSelection();
        return;
    }

    document.getElementById("loginScreen").style.display = "none";
    document.getElementById("brandScreen").style.display = "none";
    document.getElementById("billingApp").style.display = "block";

    document.getElementById("activeBrandName").textContent = selectedBrandName;

    setTodayDate();
    generateInvoiceNumber();

    selectedItems = [];
    displayBillItems();

    await refreshProducts();
    await displaySalesHistory();
}

// ==========================================
// DATE + INVOICE
// ==========================================

function setTodayDate() {
    const today = new Date();

    const date = today.getFullYear() + "-" +
        String(today.getMonth() + 1).padStart(2, "0") + "-" +
        String(today.getDate()).padStart(2, "0");

    document.getElementById("billDate").value = date;
}

function generateInvoiceNumber() {
    const number = Math.floor(100000 + Math.random() * 900000);

    document.getElementById("invoiceNumber").value = "ZUMO-" + number;
}

// ==========================================
// DISPLAY PRODUCTS
// ==========================================

function displayProducts(searchText = "") {
    const productList = document.getElementById("productList");
    productList.innerHTML = "";

    const search = searchText.toLowerCase().trim();

    const filteredProducts = products.filter(product =>
        product.name.toLowerCase().includes(search)
    );

    if (filteredProducts.length === 0) {
        productList.innerHTML =
            "<p>No products found. Click + Add Product to add your first product.</p>";
        return;
    }

    filteredProducts.forEach(function (product) {
        const card = document.createElement("div");
        card.className = "product-card";

        const title = document.createElement("h3");
        title.textContent = product.name;

        const price = document.createElement("p");
        price.textContent = "Price: ₹" + product.price.toFixed(2);

        const stock = document.createElement("p");
        stock.className = "stock";
        stock.textContent = "Stock: " + product.stock;

        const actions = document.createElement("div");
        actions.className = "product-actions";

        const addButton = document.createElement("button");
        addButton.className = "add-btn";
        addButton.textContent = "Add to Bill";
        addButton.disabled = product.stock <= 0;
        addButton.addEventListener("click", () => addToBill(product.id));

        const editButton = document.createElement("button");
        editButton.className = "edit-btn";
        editButton.textContent = "Edit";
        editButton.addEventListener("click", () => openEditProductModal(product.id));

        const deleteButton = document.createElement("button");
        deleteButton.className = "delete-btn";
        deleteButton.textContent = "Delete";
        deleteButton.addEventListener("click", () => deleteProduct(product.id));

        actions.append(addButton, editButton, deleteButton);
        card.append(title, price, stock, actions);
        productList.appendChild(card);
    });
}

// ==========================================
// BILL ITEMS + CALCULATIONS
// ==========================================

function addToBill(productId) {
    const product = products.find(p => p.id === productId);
    if (!product) return;

    if (product.stock <= 0) {
        alert("This product is out of stock.");
        return;
    }

    const existing = selectedItems.find(item => item.id === productId);

    if (existing) {
        if (existing.quantity < product.stock) {
            existing.quantity++;
        } else {
            alert("Not enough stock available.");
        }
    } else {
        selectedItems.push({
            id: product.id,
            name: product.name,
            price: product.price,
            quantity: 1,
            discount: 0
        });
    }

    displayBillItems();
}

function displayBillItems() {
    const billItems = document.getElementById("billItems");
    billItems.innerHTML = "";

    selectedItems.forEach(function (item, index) {
        const row = document.createElement("tr");

        const nameCell = document.createElement("td");
        nameCell.textContent = item.name;

        const priceCell = document.createElement("td");
        priceCell.textContent = "₹" + item.price.toFixed(2);

        const quantityCell = document.createElement("td");
        const quantityInput = document.createElement("input");

        quantityInput.type = "number";
        quantityInput.min = "1";
        quantityInput.step = "1";
        quantityInput.className = "qty-input";
        quantityInput.value = item.quantity;

        quantityInput.addEventListener("change", function () {
            changeQuantity(index, this.value);
        });

        quantityCell.appendChild(quantityInput);

        const discountCell = document.createElement("td");
        const discountInput = document.createElement("input");

        discountInput.type = "number";
        discountInput.min = "0";
        discountInput.max = "100";
        discountInput.step = "0.01";
        discountInput.className = "discount-input";
        discountInput.value = item.discount;

        discountInput.addEventListener("change", function () {
            changeDiscount(index, this.value);
        });

        discountCell.appendChild(discountInput);

        const amountCell = document.createElement("td");
        amountCell.textContent = "₹" + calculateItemTotal(item).toFixed(2);

        const removeCell = document.createElement("td");
        const removeButton = document.createElement("button");

        removeButton.className = "remove-btn";
        removeButton.textContent = "Remove";
        removeButton.addEventListener("click", () => removeItem(index));

        removeCell.appendChild(removeButton);

        row.append(nameCell, priceCell, quantityCell, discountCell, amountCell, removeCell);
        billItems.appendChild(row);
    });

    calculateBill();
}

function calculateItemTotal(item) {
    const originalAmount = item.price * item.quantity;

    return originalAmount - originalAmount * (item.discount / 100);
}

function changeQuantity(index, value) {
    let quantity = parseInt(value, 10);

    if (!Number.isInteger(quantity) || quantity < 1) {
        quantity = 1;
    }

    const item = selectedItems[index];
    const product = products.find(p => p.id === item.id);

    if (product && quantity > product.stock) {
        alert("Only " + product.stock + " items are available.");
        quantity = product.stock;
    }

    if (quantity < 1) {
        selectedItems.splice(index, 1);
    } else {
        item.quantity = quantity;
    }

    displayBillItems();
}

function changeDiscount(index, value) {
    let discount = parseFloat(value);

    if (!Number.isFinite(discount)) discount = 0;

    discount = Math.max(0, Math.min(100, discount));

    selectedItems[index].discount = discount;

    displayBillItems();
}

function removeItem(index) {
    selectedItems.splice(index, 1);
    displayBillItems();
}

function calculateBill() {
    let amountAfterDiscount = 0;
    let totalDiscount = 0;

    selectedItems.forEach(function (item) {
        const originalAmount = item.price * item.quantity;
        const discountAmount = originalAmount * (item.discount / 100);

        amountAfterDiscount += originalAmount - discountAmount;
        totalDiscount += discountAmount;
    });

    const gstRate = parseFloat(document.getElementById("gstRate").value) || 0;
    const gstAmount = amountAfterDiscount * (gstRate / 100);
    const grandTotal = amountAfterDiscount + gstAmount;

    document.getElementById("subtotal").textContent = amountAfterDiscount.toFixed(2);
    document.getElementById("totalDiscount").textContent = totalDiscount.toFixed(2);
    document.getElementById("gstAmount").textContent = gstAmount.toFixed(2);
    document.getElementById("grandTotal").textContent = grandTotal.toFixed(2);

    return {
        subtotal: amountAfterDiscount,
        totalDiscount,
        gstAmount,
        grandTotal,
        gstRate
    };
}

// ==========================================
// PRODUCT MODAL + BRAND-SPECIFIC CRUD
// ==========================================

function openAddProductModal() {
    editingProductId = null;

    document.getElementById("modalTitle").textContent = "Add New Product";
    document.getElementById("confirmProductButton").textContent = "Add Product";
    document.getElementById("newProductName").value = "";
    document.getElementById("newProductPrice").value = "";
    document.getElementById("newProductStock").value = "";

    document.getElementById("productModal").style.display = "block";
}

function openEditProductModal(productId) {
    const product = products.find(p => p.id === productId);
    if (!product) return;

    editingProductId = productId;

    document.getElementById("modalTitle").textContent = "Edit Product";
    document.getElementById("confirmProductButton").textContent = "Update Product";
    document.getElementById("newProductName").value = product.name;
    document.getElementById("newProductPrice").value = product.price;
    document.getElementById("newProductStock").value = product.stock;

    document.getElementById("productModal").style.display = "block";
}

function closeProductModal() {
    document.getElementById("productModal").style.display = "none";
    editingProductId = null;
}

async function saveProduct() {
    if (!selectedBrandId) return alert("Please select a brand first.");

    const name = document.getElementById("newProductName").value.trim();
    const price = parseFloat(document.getElementById("newProductPrice").value);
    const stock = parseInt(document.getElementById("newProductStock").value, 10);

    if (!name) return alert("Please enter product name.");
    if (!Number.isFinite(price) || price < 0) return alert("Please enter a valid price.");
    if (!Number.isInteger(stock) || stock < 0) {
        return alert("Please enter a valid whole-number stock quantity.");
    }

    const button = document.getElementById("confirmProductButton");
    button.disabled = true;

    let result;

    if (editingProductId !== null) {
        result = await supabaseClient
            .from("products")
            .update({ name, price, stock })
            .eq("id", editingProductId)
            .eq("brand_id", selectedBrandId)
            .select("id, name, price, stock")
            .single();
    } else {
        result = await supabaseClient
            .from("products")
            .insert({
                name,
                price,
                stock,
                brand_id: selectedBrandId
            })
            .select("id, name, price, stock")
            .single();
    }

    button.disabled = false;

    if (result.error) {
        alert("Could not save product: " + result.error.message);
        return;
    }

    const saved = {
        id: Number(result.data.id),
        name: result.data.name,
        price: Number(result.data.price),
        stock: Number(result.data.stock)
    };

    if (editingProductId !== null) {
        const index = products.findIndex(p => p.id === editingProductId);

        if (index >= 0) products[index] = saved;

        const billItem = selectedItems.find(item => item.id === editingProductId);

        if (billItem) {
            billItem.name = saved.name;
            billItem.price = saved.price;
        }

        alert("Product updated successfully.");
    } else {
        products.push(saved);
        alert("Product added successfully.");
    }

    closeProductModal();
    displayProducts(document.getElementById("productSearch").value);
    displayBillItems();
}

async function deleteProduct(productId) {
    const product = products.find(p => p.id === productId);
    if (!product) return;

    if (!confirm('Are you sure you want to delete "' + product.name + '"?')) return;

    const { error } = await supabaseClient
        .from("products")
        .delete()
        .eq("id", productId)
        .eq("brand_id", selectedBrandId);

    if (error) {
        alert("Could not delete product: " + error.message);
        return;
    }

    products = products.filter(p => p.id !== productId);
    selectedItems = selectedItems.filter(item => item.id !== productId);

    displayProducts(document.getElementById("productSearch").value);
    displayBillItems();

    alert("Product deleted successfully.");
}

// ==========================================
// SAVE BILL + BRAND-SPECIFIC STOCK DEDUCTION
// ==========================================

async function saveBill() {
    if (billSaving) return;

    if (!selectedBrandId) return alert("Please select a brand first.");
    if (selectedItems.length === 0) return alert("Please add products to the bill.");

    const customerName = document.getElementById("customerName").value.trim();

    if (!customerName) return alert("Please enter customer name.");

    const invoiceNumber = document.getElementById("invoiceNumber").value;
    const date = document.getElementById("billDate").value;
    const paymentMethod = document.getElementById("paymentMethod").value;
    const totals = calculateBill();

    const items = selectedItems.map(item => ({
        id: item.id,
        name: item.name,
        price: Number(item.price),
        quantity: Number(item.quantity),
        discount: Number(item.discount),
        amount: calculateItemTotal(item)
    }));

    billSaving = true;

    const button = document.getElementById("saveBillButton");
    button.disabled = true;
    button.textContent = "Saving...";

    const { error } = await supabaseClient.rpc("save_bill_and_update_stock", {
        p_invoice_number: invoiceNumber,
        p_customer_name: customerName,
        p_bill_date: date,
        p_payment_method: paymentMethod,
        p_subtotal: totals.subtotal,
        p_discount: totals.totalDiscount,
        p_gst_amount: totals.gstAmount,
        p_grand_total: totals.grandTotal,
        p_items: items,
        p_brand_id: selectedBrandId
    });

    billSaving = false;

    button.disabled = false;
    button.textContent = "Save Bill";

    if (error) {
        alert("Could not save bill: " + error.message);
        await refreshProducts();
        return;
    }

    await refreshProducts();
    await displaySalesHistory();

    alert("Bill " + invoiceNumber + " saved successfully. Stock has been updated online.");

    selectedItems = [];

    document.getElementById("customerName").value = "";
    document.getElementById("gstRate").value = 0;

    setTodayDate();
    generateInvoiceNumber();
    displayBillItems();
}

// ==========================================
// REFRESH ONLY SELECTED BRAND PRODUCTS
// ==========================================

async function refreshProducts() {
    if (!selectedBrandId) return;

    const { data, error } = await supabaseClient
        .from("products")
        .select("id, name, price, stock")
        .eq("brand_id", selectedBrandId)
        .order("name", { ascending: true });

    if (error) {
        alert("Could not load products: " + error.message);
        return;
    }

    products = (data || []).map(p => ({
        id: Number(p.id),
        name: p.name,
        price: Number(p.price),
        stock: Number(p.stock)
    }));

    displayProducts(document.getElementById("productSearch").value);
}

// ==========================================
// PRINT + NEW BILL
// ==========================================

function printBill() {
    if (selectedItems.length === 0) {
        alert("Please add products to the bill.");
        return;
    }

    window.print();
}

function newBill() {
    if (!confirm("Start a new bill?")) return;

    selectedItems = [];

    document.getElementById("customerName").value = "";
    document.getElementById("gstRate").value = 0;
    document.getElementById("paymentMethod").value = "Cash";

    setTodayDate();
    generateInvoiceNumber();
    displayBillItems();
}

// ==========================================
// BRAND-SPECIFIC SALES HISTORY
// ==========================================

async function displaySalesHistory() {
    const history = document.getElementById("salesHistory");

    history.innerHTML = "<p>Loading sales history...</p>";

    if (!selectedBrandId) {
        history.innerHTML = "<p>Please select a brand.</p>";
        return;
    }

    const { data: bills, error } = await supabaseClient
        .from("bills")
        .select("invoice_number, customer_name, bill_date, payment_method, grand_total")
        .eq("brand_id", selectedBrandId)
        .order("bill_date", { ascending: false });

    if (error) {
        history.textContent = "Could not load sales history: " + error.message;
        return;
    }

    history.innerHTML = "";

    if (!bills || bills.length === 0) {
        history.innerHTML = "<p>No sales history for this brand yet.</p>";
        return;
    }

    bills.forEach(function (bill) {
        const div = document.createElement("div");
        div.className = "history-item";

        const invoice = document.createElement("div");
        invoice.innerHTML = "<strong>Invoice: </strong>";
        invoice.append(document.createTextNode(bill.invoice_number || ""));

        const customer = document.createElement("div");
        customer.innerHTML = "<strong>Customer: </strong>";
        customer.append(document.createTextNode(bill.customer_name || ""));

        const date = document.createElement("div");
        date.innerHTML = "<strong>Date: </strong>";
        date.append(document.createTextNode(
            bill.bill_date ? new Date(bill.bill_date).toLocaleString() : ""
        ));

        const payment = document.createElement("div");
        payment.innerHTML = "<strong>Payment: </strong>";
        payment.append(document.createTextNode(bill.payment_method || ""));

        const total = document.createElement("div");
        total.innerHTML = "<strong>Total: </strong>";
        total.append(document.createTextNode(
            "₹" + Number(bill.grand_total || 0).toFixed(2)
        ));

        div.append(invoice, customer, date, payment, total);
        history.appendChild(div);
    });
}

// ==========================================
// CLEAR ONLY SELECTED BRAND SALES HISTORY
// ==========================================

async function clearHistory() {
    if (!selectedBrandId) return alert("Please select a brand first.");

    if (!confirm("Are you sure you want to clear " + selectedBrandName +
        " sales history? This cannot be undone.")) {
        return;
    }

    const { error } = await supabaseClient
        .from("bills")
        .delete()
        .eq("brand_id", selectedBrandId);

    if (error) {
        alert("Could not clear sales history: " + error.message);
        return;
    }

    await displaySalesHistory();
    alert(selectedBrandName + " sales history cleared.");
}