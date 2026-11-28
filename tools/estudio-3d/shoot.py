"""Renderiza tomas del estudio 3D (studio.html) y las guarda como PNG.

Uso: python3 shoot.py specs.json salida/
specs.json: lista de {"name": "...", "spec": {...ShotSpec}}
"""
import asyncio
import base64
import json
import subprocess
import sys
import time
from pathlib import Path

from playwright.async_api import async_playwright

PORT = 8799


async def main(specs_path: str, out_dir: str) -> None:
    out = Path(out_dir)
    out.mkdir(parents=True, exist_ok=True)
    shots = json.loads(Path(specs_path).read_text())

    server = subprocess.Popen(["python3", "-m", "http.server", str(PORT)], cwd=Path(__file__).parent,
                              stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(0.8)
    try:
        async with async_playwright() as p:
            browser = await p.chromium.launch(
                executable_path="/usr/bin/google-chrome",
                args=["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"],
            )
            page = await browser.new_page(viewport={"width": 400, "height": 400})
            errors = []
            page.on("pageerror", lambda e: errors.append(str(e)))
            page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
            await page.goto(f"http://localhost:{PORT}/studio.html")
            await page.wait_for_function("window.studio !== undefined", timeout=30000)
            await page.evaluate("window.studio.ready")
            for shot in shots:
                started = time.time()
                data_url = await page.evaluate("(spec) => window.studio.render(spec)", shot["spec"])
                png = base64.b64decode(data_url.split(",", 1)[1])
                (out / f'{shot["name"]}.png').write_bytes(png)
                print(f'{shot["name"]}  {time.time() - started:.1f}s', flush=True)
            if errors:
                print("ERRORES:", errors[:5])
            await browser.close()
    finally:
        server.terminate()


if __name__ == "__main__":
    asyncio.run(main(sys.argv[1], sys.argv[2]))
