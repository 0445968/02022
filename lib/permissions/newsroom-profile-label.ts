/** Presentation only. Never use these labels to grant authorization. */
type ProfileLabelInput={
 locale:'en'|'es';
 staffName?:string;
 staffRoles?:string;
 profile?:{name:string|null;isEditor:boolean;isAuthor:boolean}|null;
};
export function newsroomProfileLabel({locale,staffName,staffRoles,profile}:ProfileLabelInput){
 const es=locale==='es';
 const name=staffName?.trim()||profile?.name?.trim()||'';
 const firstName=name.split(/\s+/)[0];
 const greeting=(es?'Hola':'Hi')+(firstName?', '+firstName:'');
 const role=staffRoles?.trim()||(profile?.isEditor&&profile?.isAuthor?(es?'Editor y autor':'Editor and author'):profile?.isEditor?(es?'Editor':'Editor'):profile?.isAuthor?(es?'Autor':'Author'):(es?'Integrante del equipo':'Staff member'));
 return {name:name||(es?'Mi cuenta':'My account'),greeting,role};
}
