// 1. SETTINGS
const COLORS = { Natural:"#2e8b57", Physical:"#d35400", Social:"#6a3fb5", Road:"#c0182b" };
const MOODBIDRI = [13.066, 74.997];
const AREA = [[13.03, 74.96], [13.11, 75.04]];  // map cannot move outside this box
const PIN = "1234";                             // demo admin PIN, not real security
const $ = id => document.getElementById(id);

// 2. SAVED SUBMISSIONS (kept in this browser)
let submitted = [];
try { submitted = JSON.parse(localStorage.getItem("submissions")) || []; } catch (e) {}
function save() {
  try { localStorage.setItem("submissions", JSON.stringify(submitted)); }
  catch (e) { alert("Could not save in this browser."); }
}
// Approved = places in data.js + submissions the admin accepted
const approved = () => [...SEED, ...submitted.filter(a => a.status === "approved")];

// 3. THE MAP
const map = L.map("map", { maxBounds: AREA, maxBoundsViscosity: 1, minZoom: 13 }).setView(MOODBIDRI, 15);
L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
  maxZoom: 19, attribution: "&copy; OpenStreetMap contributors"
}).addTo(map);
const layer = L.layerGroup().addTo(map);
const draft = L.layerGroup().addTo(map);  // the point or road being added
let points = [];

// A place is a dot, a road is a line
function shape(a) {
  if (a.path && a.path.length > 1) return L.polyline(a.path, { color: COLORS.Road, weight: 5 });
  const at = a.path ? a.path[0] : [a.lat, a.lng];
  return L.circleMarker(at, { radius: 9, color: "#fff", weight: 2, fillColor: COLORS[a.category], fillOpacity: 1 });
}
function focus(s) {
  if (s.getBounds) map.fitBounds(s.getBounds()); else map.setView(s.getLatLng(), 17);
  s.openPopup();
}
function button(text, action) {
  const b = document.createElement("button");
  b.textContent = text;
  b.onclick = action;
  return b;
}

// 4. SHOW APPROVED PLACES (search and filter)
function render() {
  const q = $("search").value.toLowerCase(), cat = $("filter").value;
  const shown = approved().filter(a =>
    (cat === "All" || a.category === cat) &&
    `${a.name} ${a.type || ""} ${a.details || ""}`.toLowerCase().includes(q));

  layer.clearLayers();
  $("list").textContent = "";
  shown.forEach(a => {
    const info = document.createElement("div");  // textContent keeps typed text safe
    info.textContent = `${a.name} (${a.category}) ${a.details || a.type || ""}`;
    const s = shape(a).bindPopup(info).addTo(layer);
    const li = document.createElement("li");
    const b = button(a.name, () => focus(s));
    b.style.borderLeftColor = COLORS[a.category];
    li.appendChild(b);
    $("list").appendChild(li);
  });
  $("stats").textContent = shown.length ? `${shown.length} locations`
    : "Not found. Add it using the form below.";
}

// 5. PICK COORDINATES
function addPoint(lat, lng) {
  if (!L.latLngBounds(AREA).contains([lat, lng])) return alert("That point is outside Moodbidri.");
  const p = [+lat.toFixed(6), +lng.toFixed(6)];
  if ($("category").value === "Road") points.push(p); else points = [p];
  drawDraft();
}
function drawDraft() {
  draft.clearLayers();
  points.forEach(p => L.circleMarker(p, { radius: 5 }).addTo(draft));
  if (points.length > 1) L.polyline(points, { dashArray: "6" }).addTo(draft);
  $("coords").value = points.map(p => p.join(", ")).join(" | ");
}
function clearPoints() { points = []; drawDraft(); }
map.on("click", e => addPoint(e.latlng.lat, e.latlng.lng));
$("clear").onclick = clearPoints;
$("category").onchange = clearPoints;
$("gps").onclick = () => {
  if (!navigator.geolocation) return alert("No location support.");
  navigator.geolocation.getCurrentPosition(
    p => addPoint(p.coords.latitude, p.coords.longitude),
    () => alert("Location unavailable. Click the map instead."),
    { enableHighAccuracy: true });
};

// 6. SUBMIT: goes to "pending", not straight to the map
$("form").onsubmit = e => {
  e.preventDefault();
  const category = $("category").value;
  if (points.length < (category === "Road" ? 2 : 1))
    return alert(category === "Road" ? "Click at least 2 points on the road." : "Click the map first.");
  submitted.push({ name: $("name").value.trim(), category, details: $("details").value.trim(),
                   path: points, status: "pending" });
  save();
  e.target.reset();
  clearPoints();
  renderPending();
  alert("Sent for admin verification.");
};

// 7. ADMIN: approve or reject
function renderPending() {
  $("pending").textContent = "";
  const waiting = submitted.filter(a => a.status === "pending");
  if (!waiting.length) $("pending").textContent = "Nothing waiting for review.";
  waiting.forEach(a => {
    const li = document.createElement("li");
    li.append(`${a.name} (${a.category}) ${a.details} `,
      button("View", () => { draft.clearLayers(); focus(shape(a).addTo(draft).bindPopup(document.createTextNode(a.name))); $("map").scrollIntoView(); }),
      button("Approve", () => decide(a, "approved")),
      button("Reject", () => decide(a, "rejected")));
    $("pending").appendChild(li);
  });
}
function decide(a, status) {
  a.status = status;
  save(); draft.clearLayers(); renderPending(); render();
}
$("login").onclick = () => {
  if (prompt("Admin PIN") !== PIN) return alert("Wrong PIN.");
  $("admin").hidden = false;
  renderPending();
};
$("export").onclick = () => {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([JSON.stringify(approved(), null, 2)], { type: "application/json" }));
  link.download = "moodbidri-places.json";
  link.click();
};

$("search").oninput = render;
$("filter").onchange = render;
render();
