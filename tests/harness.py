import asyncio
from playwright.async_api import async_playwright
ARGS=["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader","--ignore-gpu-blocklist"]
class H:
    async def __aenter__(self):
        self.p = await async_playwright().start()
        self.b = await self.p.chromium.launch(args=ARGS)
        self.errors=[]; self.logs=[]
        return self
    async def page(self, url="http://localhost:8000/", w=1280, h=720):
        pg = await self.b.new_page(viewport={"width":w,"height":h})
        pg.on("console", lambda m: self.logs.append(f"{m.type}: {m.text}"))
        pg.on("pageerror", lambda e: self.errors.append(str(e)))
        await pg.goto(url)
        return pg
    async def __aexit__(self,*a):
        await self.b.close(); await self.p.stop()
async def wait_state(pg, st, timeout=20000):
    await pg.wait_for_function(f"window.__game && window.__game.state==='{st}'", timeout=timeout)
async def gs(pg, expr):
    return await pg.evaluate(f"(()=>{{const g=window.__game;return {expr}}})()")
