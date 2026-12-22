(function () {
  "use strict";
  var root = document.getElementById("ngo-root");
  var api = {
    csrf: "",
    get: function (url) { return request("GET", url); },
    post: function (url, body) { return request("POST", url, body); }
  };
  function request(method, url, body) {
    return fetch(url, {
      method: method,
      credentials: "same-origin",
      headers: Object.assign({ Accept: "application/json" }, body === undefined ? {} : { "Content-Type": "application/json", "X-CSRF-Token": api.csrf }),
      body: body === undefined ? undefined : JSON.stringify(body)
    }).then(function (response) {
      if (response.status === 204) return {};
      return response.json().catch(function () { throw new Error("The server returned an invalid response."); }).then(function (result) {
        if (!response.ok) {
          var error = new Error(result.error && result.error.message || "Request could not be completed.");
          error.status = response.status;
          throw error;
        }
        return result;
      });
    });
  }
  function escapeHtml(value) {
    return String(value || "").replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function load() {
    api.get("/api/session").then(function (session) {
      api.csrf = session.csrf;
      return api.get("/api/state").then(function (state) {
        NGOUI.mount({ root: root, api: api, user: session.user, state: state, onLogout: function () { location.reload(); } });
      });
    }).catch(function (error) {
      if (error.status === 401) NGOUI.showLogin(root, api, "", "login");
      else {
        root.innerHTML = '<div class="fatal" role="alert">' + escapeHtml(error.message) + ' <button type="button">Retry</button></div>';
        root.querySelector("button").addEventListener("click", load);
      }
    });
  }
  load();
})();
