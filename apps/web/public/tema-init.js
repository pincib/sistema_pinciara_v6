try {
  const t = localStorage.getItem("pinciara:tema");
  if (t === "light" || t === "dark") {
    document.documentElement.dataset.theme = t;
  }
} catch {}
