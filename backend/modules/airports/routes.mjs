import { body, fail, send } from '../../http/response.mjs';
import { isOwnerOf, requireOwner } from '../auth/service.mjs';
import { carById } from '../vehicles/service.mjs';
import { airportCatalog, airportOptions, saveCarAirports } from './service.mjs';
import { transaction } from '../../database/connection.mjs';
import { adminAudit } from '../audit/service.mjs';
import { cleanupExpired } from '../../jobs/expire-reservations.mjs';
export async function handleAirportsRoutes(req,res,url) {
    if(req.method==='GET'&&url.pathname==='/api/airports') {
        cleanupExpired();
        return send(res,200,{airports:airportCatalog(url.searchParams.get('start'),url.searchParams.get('end'))});
    }
    const match=url.pathname.match(/^\/api\/owner\/cars\/(\d+)\/airports$/);
    if(req.method==='POST'&&match) {
        const user=requireOwner(req),car=carById(Number(match[1]));
        if(!car||!isOwnerOf(user,car)) fail(403,'Không có quyền cấu hình giao xe này');
        const data=await body(req);
        transaction(()=>{saveCarAirports(car,data.airports);adminAudit(user,'CAR_AIRPORTS_UPDATED',car.id,JSON.stringify(data.airports));});
        return send(res,200,{airports:airportOptions(car.id)});
    }
    return false;
}
