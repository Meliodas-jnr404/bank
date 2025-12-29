document.addEventListener("DOMContentLoaded", function () {
  var API_BASE = "";
  var accounts = {
    checking: parseCurrency(document.getElementById("balance-checking").textContent),
    savings: parseCurrency(document.getElementById("balance-savings").textContent),
    business: parseCurrency(document.getElementById("balance-business").textContent),
  };
  var fromSelect = document.getElementById("from-select");
  var toSelect = document.getElementById("to-select");
  var amountInput = document.getElementById("transfer-amount");
  var transferButton = document.getElementById("transfer-button");
  var totalBalanceEl = document.getElementById("total-balance");
  var txList = document.getElementById("transactions-list");

  function parseCurrency(s) {
    var n = s.replace(/[^0-9.-]/g, "");
    return parseFloat(n || "0");
  }
  function formatCurrency(n) {
    return (
      "$" +
      n.toLocaleString(undefined, {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })
    );
  }
  function setBalance(id, value) {
    accounts[id] = value;
    var el = document.getElementById("balance-" + id);
    if (el) el.textContent = formatCurrency(value);
  }
  function recomputeTotal() {
    var total = accounts.checking + accounts.savings + accounts.business;
    totalBalanceEl.textContent = formatCurrency(total);
  }
  function appendTransaction(title, sub, amt) {
    var row = document.createElement("div");
    row.className = "tx";
    var left = document.createElement("div");
    left.className = "tx-col";
    var t = document.createElement("div");
    t.className = "tx-title";
    t.textContent = title;
    var s = document.createElement("div");
    s.className = "tx-sub";
    s.textContent = sub;
    left.appendChild(t);
    left.appendChild(s);
    var r = document.createElement("div");
    r.className = "tx-amt " + (amt < 0 ? "negative" : "positive");
    r.textContent = (amt < 0 ? "-" : "+") + formatCurrency(Math.abs(amt));
    row.appendChild(left);
    row.appendChild(r);
    txList.insertBefore(row, txList.firstChild);
  }
  transferButton.addEventListener("click", async function () {
    var from = fromSelect.value;
    var to = toSelect.value;
    var amount = parseFloat(amountInput.value);
    if (!from || !to) return;
    if (isNaN(amount) || amount <= 0) return;
    try {
      var resp = await fetch(API_BASE + "/api/transfer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ from: from, to: to, amount: amount }),
      });
      var data = await resp.json();
      if (!resp.ok) {
        alert(data.error || "Transfer failed");
        return;
      }
      accounts = data.accounts;
      setBalance("checking", accounts.checking);
      setBalance("savings", accounts.savings);
      setBalance("business", accounts.business);
      totalBalanceEl.textContent = formatCurrency(data.total);
      var toLabel = toSelect.options[toSelect.selectedIndex].text;
      appendTransaction("Transfer", "To " + toLabel, -amount);
      amountInput.value = "";
    } catch (e) {
      alert("Network error");
    }
  });

  (async function loadAccounts(){
    try {
      var resp = await fetch(API_BASE + "/api/accounts");
      var data = await resp.json();
      if (resp.ok && data && data.accounts) {
        accounts = data.accounts;
        setBalance("checking", accounts.checking);
        setBalance("savings", accounts.savings);
        setBalance("business", accounts.business);
        totalBalanceEl.textContent = formatCurrency(data.total);
      } else {
        recomputeTotal();
      }
    } catch(e) {
      recomputeTotal();
    }
  })();
});
