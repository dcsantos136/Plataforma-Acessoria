(async()=>{
 const params=new URLSearchParams(location.search);
 params.set("u",decodeURIComponent(location.pathname.split("/").pop()));
 const esc=x=>String(x??"").replace(/[&<>"']/g,c=>"&#"+c.charCodeAt(0)+";");
 const api=async(url,opts)=>{const r=await fetch(url,{headers:{"content-type":"application/json"},...opts});const data=await r.json();if(!r.ok)throw Error(data.error);return data;};
 const navigate=route=>location.assign("/app#"+route);
 if(localStorage.getItem("vetra_theme")==="light"){document.documentElement.dataset.theme="light";document.body.style.background="#f0f4fa";}
 if(!params.get("u"))return navigate("profile");
 await window.sportProfile(document.querySelector("main"),{params,esc,api,navigate});
})();