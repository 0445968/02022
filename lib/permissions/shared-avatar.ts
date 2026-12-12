import {safeAvatar} from './reader-account-contract';
import {DEFAULT_READER_AVATAR} from '../public-reader-avatar';

/** Account choice wins; only a server-resolved, already-public byline image may be a fallback. */
export function sharedAvatar(readerChoice:unknown,publicAuthorHeadshot:string|null|undefined):string{
 return safeAvatar(readerChoice)??publicAuthorHeadshot??DEFAULT_READER_AVATAR;
}
