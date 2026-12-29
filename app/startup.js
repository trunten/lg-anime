// Keep this separate so an old engine can report parse failures in later scripts.
(function () {
  var state = "opening", layer = document.getElementById("startup");
  var retry = document.getElementById("retryStart");
  var timer = setTimeout(function () { failed("Menu did not start within 12 seconds."); }, 12000);
  function failed(message) {
    if (state !== "opening") return;
    state = "failed";
    clearTimeout(timer);
    document.getElementById("startTitle").textContent = "Koma couldn’t start";
    document.getElementById("startReason").textContent =
      String(message).slice(0, 240) + "  •  " + navigator.userAgent.slice(0, 160);
    retry.style.display = "block";
    retry.focus();
  }
  function onError(e) {
    var script = e.filename || (e.target && e.target.src) || "";
    if (!e.message && (!e.target || e.target.tagName !== "SCRIPT")) return;
    failed((script.split("/").pop() || "Startup") + " (line " + (e.lineno || "?") +
      ") — " + (e.message || "Could not load script"));
  }
  function key(e) {
    if (state !== "failed") return;
    e.stopImmediatePropagation();
    if (e.keyCode === 13) { e.preventDefault(); location.reload(); }
    if (e.keyCode === 461 || e.keyCode === 10009 || e.keyCode === 27) window.close();
  }
  retry.onclick = function () { location.reload(); };
  window.addEventListener("error", onError, true);
  document.addEventListener("keydown", key, true);
  window.komaStarted = function () {
    if (state !== "opening") return;
    state = "ready";
    clearTimeout(timer);
    window.removeEventListener("error", onError, true);
    document.removeEventListener("keydown", key, true);
    layer.parentNode.removeChild(layer);
  };
})();
