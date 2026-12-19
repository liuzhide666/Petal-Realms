import {onRequest} from '../functions/api/[[path]].js';
export {ProtectedRoom} from './room.mjs';
export default {fetch(request,env){
 if(!new URL(request.url).pathname.startsWith('/api/'))return env.ASSETS.fetch(request);
 return onRequest({request,env});
}};
