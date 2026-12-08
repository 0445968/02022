import 'server-only';
import {cache} from 'react';
/** One consistent request-scoped timestamp for server-rendered visibility checks. */
export const requestTimestamp=cache(()=>Date.now());
