import { COOKIE, presmeruj } from '../_lib.js';

export function onRequestGet() {
  return presmeruj('/', { 'Set-Cookie': `${COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax` });
}
