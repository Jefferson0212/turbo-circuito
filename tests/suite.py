# Suite de pruebas automatizadas (Playwright + Chromium headless con WebGL por software)
import asyncio, sys, json, time
sys.path.insert(0,'./tests')
from harness import *
VER = sys.argv[1]
import os; os.makedirs('./tests/capturas', exist_ok=True)
R = {}
SH = './tests/capturas/'+VER+'_'
async def fresh(h, w=1280, hh=720):
    pg = await h.page(w=w,h=hh)
    await pg.add_script_tag(path='./tests/autopilot.js')
    await wait_state(pg,'MENU')
    return pg
async def start(pg, diff='normal'):
    await pg.click(f'[data-diff="{diff}"]'); await pg.click('#btn-start'); await wait_state(pg,'JUGANDO')
async def place(pg, expr):
    await pg.evaluate(f"(()=>{{const g=window.__game;{expr}}})()")

async def main():
    async with H() as h:
        # ---- P-01 inicio
        t0=time.time(); pg = await h.page(); await pg.add_script_tag(path='./tests/autopilot.js')
        await wait_state(pg,'MENU'); load=time.time()-t0
        model = await gs(pg,'g.car.modelSource')
        await pg.wait_for_timeout(800); await pg.screenshot(path=SH+'menu.png')
        t1=time.time(); await pg.click('#btn-start'); await pg.wait_for_timeout(1200)
        await pg.screenshot(path=SH+'countdown.png')
        await wait_state(pg,'JUGANDO'); cd=time.time()-t1
        R['P01']=dict(load_s=round(load,2), model=model, countdown_s=round(cd,2), errors=list(h.errors))
        # ---- P-02 control principal: velocidad máxima sin nitro + giro
        await pg.evaluate("window.__stop = window.__auto({}); 1")
        maxsp=0
        for _ in range(24):
            await pg.wait_for_timeout(500); maxsp=max(maxsp, await gs(pg,'g.car.speed'))
        await pg.screenshot(path=SH+'drive.png')
        await pg.evaluate("window.__stop(); 1")
        await pg.wait_for_timeout(300)
        h0 = await gs(pg,'g.car.heading'); await pg.keyboard.down('KeyW'); await pg.keyboard.down('KeyA'); await pg.wait_for_timeout(1000)
        h1 = await gs(pg,'g.car.heading'); await pg.keyboard.up('KeyA'); await pg.keyboard.up('KeyW')
        R['P02']=dict(max_speed=round(maxsp,1), limit=36, kmh_max=await gs(pg,'Math.round(36*3.6*1.6)'), heading_delta_A=round(h1-h0,2))
        # ---- P-03 colisiones: cono, barrera, nitro
        await pg.keyboard.press('KeyR'); await wait_state(pg,'JUGANDO')
        await place(pg,"const c=g.props.cones[0];const i=g.track.query(c.mesh.position).index;const p=g.track.points[(i-12+600)%600].clone().addScaledVector(g.track.normals[(i-12+600)%600], g.track.query(c.mesh.position).lateral);g.car.reset(p,g.track.headingAt(i));g.trackIndex=(i-12+600)%600;g.car.speed=25")
        tl0 = await gs(pg,'g.timeLeft'); await pg.keyboard.down('KeyW'); await pg.wait_for_timeout(1500); await pg.keyboard.up('KeyW')
        cone = await gs(pg,"({hit:g.props.cones[0].hit,conesHit:g.stats.conesHit,tl:g.timeLeft})")
        await pg.screenshot(path=SH+'cone.png')
        # barrera: rumbo perpendicular hacia afuera
        await place(pg,"const i=200;g.car.reset(g.track.points[i].clone(),Math.atan2(g.track.normals[i].x,g.track.normals[i].z));g.trackIndex=i;g.car.speed=30")
        await pg.keyboard.down('KeyW'); maxd=0
        for _ in range(8):
            await pg.wait_for_timeout(250); maxd=max(maxd, await gs(pg,'g.track.query(g.car.position,g.trackIndex).distance'))
        await pg.keyboard.up('KeyW')
        await pg.screenshot(path=SH+'barrier.png')
        # nitro
        await place(pg,"const i=20;const p=g.track.pointAt(0.06-20/600,-2.5);g.car.reset(p,g.track.headingAt(16));g.trackIndex=16;g.car.speed=20")
        n0 = await gs(pg,'g.car.nitro'); await pg.evaluate("window.__stop = window.__auto({lat:-2.5}); 1"); await pg.wait_for_timeout(2500); await pg.evaluate("window.__stop(); 1")
        n1 = await gs(pg,'g.car.nitro')
        await pg.keyboard.press('Space'); await pg.wait_for_timeout(300)
        boost = await gs(pg,"({boost:g.car.boostTime>0,state:g.state,raceTime:g.raceTime})")
        R['P03']=dict(cone=cone, time_before=round(tl0,1), barrier_max_dist=round(maxd,2), barrier_limit=15-1.6, nitro_before=n0, nitro_after=n1, after_space=boost)
        await pg.close()
        # ---- P-04 fin y reinicio
        pg = await fresh(h, 800, 450); await start(pg,'normal')
        await pg.evaluate("window.__stop = window.__auto({nitro:true}); 1")
        await pg.wait_for_function("['VICTORIA','DERROTA'].includes(window.__game.state)", timeout=300000)
        await pg.evaluate("window.__stop(); 1")
        await pg.set_viewport_size({"width":1280,"height":720}); await pg.wait_for_timeout(800)
        await pg.screenshot(path=SH+'victory.png')
        fin = await gs(pg,"({state:g.state,laps:g.lapTimes.map(x=>+x.toFixed(2)),race:+g.raceTime.toFixed(2),best:g._getBest(),cones:g.stats.conesHit,barrier:g.stats.barrierHits})")
        await pg.keyboard.press('KeyR'); await pg.wait_for_timeout(300)
        rs = await gs(pg,"({state:g.state,lap:g.lap,cp:g.nextCp,conesUp:g.props.cones.every(c=>!c.hit),t:g.timeLeft})")
        await wait_state(pg,'JUGANDO'); await place(pg,"g.timeLeft=0.5"); await pg.wait_for_timeout(1500)
        await pg.screenshot(path=SH+'defeat.png')
        lose = await gs(pg,"g.state")
        await pg.click('#btn-menu'); await wait_state(pg,'MENU'); await start(pg,'dificil')
        await pg.evaluate("window.__stop = window.__auto({nitro:true}); 1")
        await pg.wait_for_function("['VICTORIA','DERROTA'].includes(window.__game.state)", timeout=300000)
        hard = await gs(pg,"({state:g.state,race:+g.raceTime.toFixed(2),left:+g.timeLeft.toFixed(2),cones:g.stats.conesHit})")
        R['P04']=dict(finish=fin, after_R=rs, forced_timeout=lose, hard_autopilot=hard)
        await pg.close()
        # ---- P-05 casos límite
        pg = await fresh(h, 800, 450); await start(pg)
        # (a) tecla "pegada" al perder el foco
        await pg.keyboard.down('KeyW'); await pg.wait_for_timeout(800)
        await pg.evaluate("window.dispatchEvent(new Event('blur')); 1")
        await pg.evaluate("1")  # keyup se pierde: no se envía
        sp1 = await gs(pg,'g.car.speed'); await pg.wait_for_timeout(1500); sp2 = await gs(pg,'g.car.speed'); up = await gs(pg,'g.input.state.up')
        await pg.keyboard.up('KeyW')
        # (b) fotograma largo (bloqueo de 3 s del hilo principal, como al volver de otra pestaña)
        await pg.keyboard.press('KeyR'); await wait_state(pg,'JUGANDO')
        await place(pg,"const i=200;g.car.reset(g.track.points[i].clone(),g.track.headingAt(i));g.trackIndex=i;g.car.speed=35")
        before = await gs(pg,"({idx:g.trackIndex,cp:g.nextCp,tl:g.timeLeft})")
        await pg.evaluate("(()=>{const t=performance.now();while(performance.now()-t<3000){};return 1})()")
        await pg.wait_for_timeout(400)
        after = await gs(pg,"({idx:g.trackIndex,cp:g.nextCp,tl:g.timeLeft,dist:g.track.query(g.car.position,g.trackIndex).distance,state:g.state,lapsLeft:g.lap})")
        await pg.screenshot(path=SH+'longframe.png')
        # (c) Espacio tras iniciar con el mouse
        await pg.keyboard.press('KeyR'); await pg.wait_for_timeout(100)
        await pg.click('#btn-menu-p') if False else None
        await pg.evaluate("window.__game.toMenu(); 1"); await pg.click('#btn-start'); await wait_state(pg,'JUGANDO')
        await pg.keyboard.down('KeyW'); await pg.wait_for_timeout(2000)
        rt1 = await gs(pg,'g.raceTime'); await pg.keyboard.press('Space'); await pg.wait_for_timeout(300); await pg.keyboard.up('KeyW')
        sp_state = await gs(pg,"({state:g.state,raceTime:g.raceTime})")
        # (d) redimensionar ventana
        await pg.set_viewport_size({"width":700,"height":700}); await pg.wait_for_timeout(500)
        asp = await gs(pg,'g.sceneMgr.camera.aspect')
        # (e) cambio de pestaña simulado (visibilitychange)
        await pg.evaluate("Object.defineProperty(document,'hidden',{configurable:true,get:()=>true}); document.dispatchEvent(new Event('visibilitychange')); 1")
        await pg.wait_for_timeout(300); vis = await gs(pg,'g.state')
        R['P05_visibility']=vis
        R['P05']=dict(stuck_key=dict(speed_before=round(sp1,1), speed_after=round(sp2,1), up_after_blur=up),
                      long_frame=dict(before=before, after=after),
                      space_after_click=dict(raceTime_before=round(rt1,2), after=sp_state),
                      resize_aspect=round(asp,3))
        fps = await pg.evaluate("""()=>new Promise(r=>{let n=0;const t0=performance.now();function f(){n++;if(performance.now()-t0<3000)requestAnimationFrame(f);else r(n/3)}requestAnimationFrame(f)})""")
        R['fps_headless_700x700']=round(fps,1)
        R['errors']=h.errors
        ua = await pg.evaluate("navigator.userAgent"); R['ua']=ua
        await pg.close()
    print(json.dumps(R, indent=1, ensure_ascii=False))
    json.dump(R, open(f'./tests/results_{VER}.json','w'), indent=1, ensure_ascii=False)
asyncio.run(main())
