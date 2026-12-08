# FarmerCare
Run on a computer: `node server.js` then open http://localhost:3000
Same WiFi phones: open http://<computer-IP>:3000 (camera button needs https; the Upload button works everywhere).
Public internet: upload this folder to Render/Railway (Start command: `npm start`). Use https there so the camera works.
Data is stored in db.json. On free hosts the disk may reset, so attach a persistent disk or move to a database later.
Opening public/index.html directly (no server) still works, but data stays on that phone only.
