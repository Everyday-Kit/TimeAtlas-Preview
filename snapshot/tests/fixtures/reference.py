"""Regenerate independent fixtures offline with skyfield 1.55, skyfield-data 7.0.0 and JPL DE421."""
from skyfield.api import load,load_file,wgs84
from skyfield import almanac
from skyfield_data import get_skyfield_data_path
from datetime import datetime,timedelta
from pathlib import Path
from zoneinfo import ZoneInfo
import json,subprocess
ts=load.timescale(builtin=True)
e=load_file(str(Path(get_skyfield_data_path())/'de421.bsp'))
cities=json.loads(subprocess.check_output(["node","--import","tsx","--input-type=module","-e","import {cities} from './src/data/cities.ts';console.log(JSON.stringify(cities))"],cwd=Path(__file__).resolve().parents[2]))
rows=[]
for name,dates in {
 'new-york':['2024-03-10','2024-11-03','2024-04-08'],
 'guangzhou':['2026-12-21','2024-02-29'],
 'singapore':['2026-03-20','2026-09-23'],
 'sydney':['2026-06-21','2026-12-21'],
 'london':['2025-03-30','2025-10-26'],
 'kathmandu':['2025-08-12'],
 'chatham':['2026-09-27'],'lord-howe':['2026-04-05','2026-10-04'],
 'kiritimati':['2026-01-01'],'pago-pago':['2026-01-01'],
 'reykjavik':['2026-06-21','2026-12-21'],
 'tromso':['2026-06-21','2026-12-21','2026-05-15','2026-03-20'],
 'mcmurdo':['2026-06-21','2026-12-21','2026-09-23']
}.items():
 c=next((x for x in cities if x['id']==name),None)
 if c:lat,lon,zone=c['lat'],c['lon'],c['zone']
 else:lat,lon,zone=(69.6492,18.9553,'Europe/Oslo') if name=='tromso' else (-77.85,166.67,'Antarctica/McMurdo')
 obs=e['earth']+wgs84.latlon(lat,lon)
 for date in dates:
  start=datetime.fromisoformat(date).replace(tzinfo=ZoneInfo(zone))
  t0,t1=[ts.from_datetime(start+timedelta(days=i)) for i in (0,1)]
  t=ts.from_datetime(start+timedelta(hours=12))
  def millis(t):return round(t.utc_datetime().timestamp()*1000)
  row=dict(name=name,lat=lat,lon=lon,zone=zone,date=date,at=millis(t),phase=round(almanac.moon_phase(e,t).degrees,6),light=round(almanac.fraction_illuminated(e,'moon',t),7))
  for body in ['sun','moon']:
   alt,az,_=obs.at(t).observe(e[body]).apparent().altaz()
   row[body]=[round(alt.degrees,6),round(az.degrees,6)]
  for key,fun in [('rise',almanac.find_risings),('set',almanac.find_settings)]:
   times,real=fun(obs,e['sun'],t0,t1,horizon_degrees=-.833)
   row[key]=next((millis(x) for x,ok in zip(times,real) if ok),None)
  rows.append(row)
Path(__file__).with_name('reference.json').write_text(json.dumps(rows,indent=1)+'\n')
