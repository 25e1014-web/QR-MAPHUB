"use strict";

/* QR MAP PRO - upgraded edition
   Place search uses OpenStreetMap Nominatim (no Google API key).
   Please use search responsibly: this app waits between requests.
*/
const STORAGE_KEY = "qrMapPro.spots.v1";
const LANG_KEY = "qrMapPro.language";
const DEFAULT_CENTER = [34.6873, 135.5259];
const NOMINATIM_URL = "https://nominatim.openstreetmap.org/search";

let spots = [];
let markers = {};
let map;
let qrScanner = null;
let currentLanguage = localStorage.getItem(LANG_KEY) || "ja";
let currentLocationMarker = null;
let searchResultMarker = null;
let selectedPlace = null;
let searchTimer = null;
let lastSearchAt = 0;
let baseLayers = {};
let activeLayer = null;

const translations = {
 ja:{
  title:"訪問した場所を地図に記録。",subtitle:"QRコードを読み込んで訪問場所を管理しましょう。",
  myLocation:"現在地",totalSpots:"登録スポット",categories:"カテゴリー",latest:"最新の登録",
  scanner:"QRコード読み込み",scannerHelp:"場所,緯度,経度 の形式で読み込みます。",
  startCamera:"カメラを起動",stopCamera:"停止",upload:"QR画像をアップロード",uploadHelp:"画像ファイルを選択してください",
  scanWaiting:"QRコードを読み込んでください。",manualEntry:"QRテキストを手入力（テスト用）",register:"登録",
  dataTitle:"データ管理",export:"JSON Export",import:"JSON Import",clearAll:"すべて削除",
  mapTitle:"訪問スポットマップ",mapHelp:"場所を検索して地図上で選択できます。",
  placeSearch:"場所・駅・施設名を入力...",searchHint:"場所を入力して「検索」を押してください。例：大阪城、Kathmandu",
  globalMap:"世界地図（標準）",japanMap:"日本地図（国土地理院）",standardMap:"標準地図",aerialMap:"日本・航空写真",searchPlace:"検索",mapAttribution:"地図データ：OpenStreetMap（世界地図）/ 国土地理院（日本）",
  selectedPlace:"選択した場所",saveAsSpot:"QR MAPに登録",directions:"経路を検索",
  listTitle:"スポット一覧",search:"登録済みスポットを検索",allCategories:"すべてのカテゴリー",
  emptyTitle:"まだスポットがありません",emptyHelp:"QRコードを読み込んでください。",
  editTitle:"スポットを編集",name:"場所の名前",category:"カテゴリー",memo:"メモ",cancel:"キャンセル",save:"保存",
  view:"地図で見る",edit:"編集",delete:"削除",footer:"データはこのブラウザに保存されます。",
  invalid:"QR形式が正しくありません。",duplicate:"このスポットは登録済みです。",added:"スポットを登録しました。",
  updated:"スポットを更新しました。",confirmDelete:"このスポットを削除しますか？",confirmClear:"すべて削除しますか？",
  backupDone:"バックアップを保存しました。",importError:"JSONファイルを読み込めませんでした。",
  cameraError:"カメラを起動できませんでした。",cameraSecure:"カメラにはHTTPSまたはlocalhostが必要です。",
  locationError:"現在地を取得できませんでした。",nameRequired:"場所の名前を入力してください。",
  searching:"場所を検索しています…",searchFailed:"検索できませんでした。時間をおいて再度お試しください。",
  noResults:"候補が見つかりませんでした。",selectPlace:"候補を選択すると地図に表示します。",
  searchTooShort:"2文字以上入力してください。",locationFound:"現在地を表示しました。",spotSaved:"訪問スポットに登録しました。",
  imported:"件のスポットを読み込みました。",invalidCoordinates:"緯度・経度が正しくありません。"
 },
 en:{
  title:"Pin your visits on the map.",subtitle:"Scan QR codes and manage places you visit.",
  myLocation:"My location",totalSpots:"Saved spots",categories:"Categories",latest:"Latest addition",
  scanner:"QR Code Scanner",scannerHelp:"Scan QR data in name,latitude,longitude format.",
  startCamera:"Start camera",stopCamera:"Stop",upload:"Upload QR image",uploadHelp:"Choose an image file",
  scanWaiting:"Scan a QR code.",manualEntry:"Enter QR text manually (test)",register:"Add",
  dataTitle:"Data management",export:"Export JSON",import:"Import JSON",clearAll:"Clear all",
  mapTitle:"Visited places map",mapHelp:"Search for a place and select it on the map.",
  placeSearch:"Enter a place, station or facility...",searchHint:"Enter a place and press Search. Examples: Osaka Castle, Kathmandu",
  globalMap:"Global map (standard)",japanMap:"Japan map (GSI)",standardMap:"Standard map",aerialMap:"Japan aerial photo",searchPlace:"Search",mapAttribution:"Map data: OpenStreetMap (global) / GSI (Japan)",
  selectedPlace:"Selected place",saveAsSpot:"Save to QR MAP",directions:"Get directions",
  listTitle:"Spot list",search:"Search saved spots",allCategories:"All categories",
  emptyTitle:"No spots yet",emptyHelp:"Scan a QR code to add a place.",
  editTitle:"Edit spot",name:"Place name",category:"Category",memo:"Memo",cancel:"Cancel",save:"Save",
  view:"View map",edit:"Edit",delete:"Delete",footer:"Data is saved in this browser.",
  invalid:"Invalid QR format.",duplicate:"This place is already registered.",added:"Spot added.",
  updated:"Spot updated.",confirmDelete:"Delete this spot?",confirmClear:"Delete all spots?",
  backupDone:"Backup downloaded.",importError:"Could not read JSON file.",
  cameraError:"Could not start camera.",cameraSecure:"Camera requires HTTPS or localhost.",
  locationError:"Could not get your location.",nameRequired:"Enter a place name.",
  searching:"Searching places…",searchFailed:"Search failed. Please try again later.",
  noResults:"No matching places found.",selectPlace:"Select a suggestion to show it on the map.",
  searchTooShort:"Enter at least 2 characters.",locationFound:"Your location is displayed.",spotSaved:"Place saved to your visited spots.",
  imported:" spots imported.",invalidCoordinates:"Latitude or longitude is invalid."
 }
};
function t(key){return translations[currentLanguage]?.[key] || key;}
function escapeHtml(value){return String(value).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function createId(){return (window.crypto && crypto.randomUUID)?crypto.randomUUID():"spot-"+Date.now()+"-"+Math.random().toString(16).slice(2);}
function showMessage(text,type=""){const el=document.getElementById("scanMessage");el.textContent=text;el.className="message "+type;}
function setSearchStatus(text){document.getElementById("placeSearchStatus").textContent=text;}

function loadSpots(){
 try{
  const saved=JSON.parse(localStorage.getItem(STORAGE_KEY)||"[]");
  spots=Array.isArray(saved)?saved.filter(s=>
   s&&typeof s.name==="string"&&Number.isFinite(Number(s.lat))&&Number.isFinite(Number(s.lng))&&
   Number(s.lat)>=-90&&Number(s.lat)<=90&&Number(s.lng)>=-180&&Number(s.lng)<=180
  ).map(s=>({...s,id:s.id||createId(),lat:Number(s.lat),lng:Number(s.lng),
   category:s.category||"Other",memo:s.memo||"",time:s.time||s.createdAt||new Date().toISOString()})):[];
  saveSpots();
 }catch(e){console.error("Storage read failed",e);spots=[];}
}
function saveSpots(){localStorage.setItem(STORAGE_KEY,JSON.stringify(spots));}

function initMap(){
 map=L.map("map").setView(DEFAULT_CENTER,12);

 // Global map: OpenStreetMap tiles cover countries worldwide.
 baseLayers.global=L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",{
  attribution:'&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>',
  maxZoom:19
 });

 // GSI layers are intended for Japan; outside Japan they may show blank tiles.
 baseLayers.gsi=L.tileLayer("https://cyberjapandata.gsi.go.jp/xyz/std/{z}/{x}/{y}.png",{
  attribution:'出典：<a href="https://www.gsi.go.jp/" target="_blank" rel="noopener">国土地理院</a>',
  maxZoom:18
 });
 baseLayers.photo=L.tileLayer("https://cyberjapandata.gsi.go.jp/xyz/seamlessphoto/{z}/{x}/{y}.jpg",{
  attribution:'出典：<a href="https://www.gsi.go.jp/" target="_blank" rel="noopener">国土地理院</a>',
  maxZoom:18
 });

 // Always start with the worldwide map so Nepal, Japan, India, etc. display.
 activeLayer=baseLayers.global;
 activeLayer.addTo(map);
 document.getElementById("mapLayerSelect").value="global";
}
function changeMapLayer(name){
 if(!baseLayers[name])return;
 if(activeLayer)map.removeLayer(activeLayer);
 activeLayer=baseLayers[name];
 activeLayer.addTo(map);
}

function parseQrText(text){
 const parts=String(text).trim().split(",");
 if(parts.length!==3)return null;
 const name=parts[0].trim(),lat=Number(parts[1]),lng=Number(parts[2]);
 if(!name||!Number.isFinite(lat)||!Number.isFinite(lng)||lat < -90||lat > 90||lng < -180||lng > 180)return null;
 return {name,lat,lng};
}
function addSpot(data,options={}){
 if(!data||!data.name)return false;
 const duplicate=spots.some(s=>s.name.trim().toLowerCase()===data.name.trim().toLowerCase());
 if(duplicate){if(!options.silent)showMessage(t("duplicate"),"error");return false;}
 const spot={id:createId(),name:data.name.trim(),lat:Number(data.lat),lng:Number(data.lng),time:new Date().toISOString(),category:data.category||"Other",memo:data.memo||""};
 if(!Number.isFinite(spot.lat)||!Number.isFinite(spot.lng)||spot.lat < -90||spot.lat > 90||spot.lng < -180||spot.lng > 180){if(!options.silent)showMessage(t("invalidCoordinates"),"error");return false;}
 spots.push(spot);refreshApp();map.setView([spot.lat,spot.lng],15);
 if(markers[spot.id])markers[spot.id].openPopup();
 if(!options.silent)showMessage(t("added")+" "+spot.name,"success");
 return true;
}
function addSpotFromText(text){const data=parseQrText(text);if(!data){showMessage(t("invalid"),"error");return false;}return addSpot(data);}

async function scanImage(file){
 if(!file)return;
 if(!window.Html5Qrcode){showMessage("QR library is not loaded.","error");return;}
 const scanner=new Html5Qrcode("reader");
 try{const result=await scanner.scanFile(file,true);addSpotFromText(result);}
 catch(e){showMessage(currentLanguage==="ja"?"QRコードを読み取れませんでした。":"Could not read QR code from image.","error");}
 finally{try{await scanner.clear();}catch(e){console.debug(e);}}
}
async function startCamera(){
 if(!window.isSecureContext){alert(t("cameraSecure"));return;}
 if(!window.Html5Qrcode){alert("QR library is not loaded.");return;}
 try{
  if(!qrScanner)qrScanner=new Html5Qrcode("reader");
  await qrScanner.start({facingMode:"environment"},{fps:10,qrbox:{width:230,height:230}},
   decodedText=>{const success=addSpotFromText(decodedText);if(success)stopCamera();},()=>{});
  document.getElementById("startCameraBtn").disabled=true;
  document.getElementById("stopCameraBtn").disabled=false;
 }catch(e){alert(t("cameraError")+" "+e.message);}
}
async function stopCamera(){
 if(qrScanner&&qrScanner.isScanning){try{await qrScanner.stop();}catch(e){console.error(e);}}
 document.getElementById("startCameraBtn").disabled=false;
 document.getElementById("stopCameraBtn").disabled=true;
}

function renderMarkers(){
 Object.values(markers).forEach(m=>map.removeLayer(m));markers={};
 spots.forEach(spot=>{
  const marker=L.marker([Number(spot.lat),Number(spot.lng)]).addTo(map);
  marker.bindPopup(`<b>${escapeHtml(spot.name)}</b><br>${escapeHtml(spot.category)}<br>${escapeHtml(new Date(spot.time||spot.createdAt).toLocaleString())}`);
  markers[spot.id]=marker;
 });
}
function renderList(){
 const list=document.getElementById("spotList"),empty=document.getElementById("emptyState");
 const search=document.getElementById("searchInput").value.trim().toLowerCase();
 const category=document.getElementById("categoryFilter").value;
 const filtered=spots.filter(s=>s.name.toLowerCase().includes(search)&&(category==="all"||s.category===category));
 list.innerHTML="";empty.classList.toggle("hidden",filtered.length>0||spots.length>0);
 if(spots.length===0){empty.classList.remove("hidden");return;}
 if(filtered.length===0){empty.classList.remove("hidden");empty.querySelector("b").textContent=currentLanguage==="ja"?"検索結果がありません":"No matching saved spots";empty.querySelector("small").textContent="";return;}
 empty.classList.add("hidden");
 filtered.forEach(spot=>{
  const item=document.createElement("div");item.className="spot-item";
  item.innerHTML=`<div><div class="spot-name">${escapeHtml(spot.name)}</div><div class="spot-meta">${escapeHtml(spot.lat)}, ${escapeHtml(spot.lng)}</div><div class="spot-meta">${escapeHtml(new Date(spot.createdAt).toLocaleString())}</div><span class="spot-category">${escapeHtml(spot.category)}</span></div>
  <div class="spot-actions"><button class="mini-btn" data-action="view" data-id="${escapeHtml(spot.id)}">${t("view")}</button><button class="mini-btn" data-action="edit" data-id="${escapeHtml(spot.id)}">${t("edit")}</button><button class="mini-btn delete" data-action="delete" data-id="${escapeHtml(spot.id)}">${t("delete")}</button></div>`;
  list.appendChild(item);
 });
}
function updateStats(){
 document.getElementById("totalCount").textContent=spots.length;
 document.getElementById("categoryCount").textContent=new Set(spots.map(s=>s.category)).size;
 document.getElementById("lastAddedValue").textContent=spots.length?spots[spots.length-1].name:"—";
 document.getElementById("mapSpotCount").textContent=spots.length+(currentLanguage==="ja"?" 件":" spots");
 const filter=document.getElementById("categoryFilter"),selected=filter.value;
 filter.innerHTML=`<option value="all">${t("allCategories")}</option>`;
 [...new Set(spots.map(s=>s.category))].sort().forEach(cat=>{const o=document.createElement("option");o.value=cat;o.textContent=cat;filter.appendChild(o);});
 if([...filter.options].some(o=>o.value===selected))filter.value=selected;
}
function refreshApp(){saveSpots();renderMarkers();renderList();updateStats();}
function viewSpot(id){const s=spots.find(x=>x.id===id);if(!s)return;map.setView([s.lat,s.lng],16);markers[id]?.openPopup();}
function editSpot(id){
 const s=spots.find(x=>x.id===id);if(!s)return;
 document.getElementById("editId").value=s.id;document.getElementById("editName").value=s.name;
 document.getElementById("editCategory").value=s.category;document.getElementById("editLat").value=s.lat;
 document.getElementById("editLng").value=s.lng;document.getElementById("editMemo").value=s.memo||"";
 document.getElementById("editDialog").showModal();
}
function saveEdit(event){
 event.preventDefault();const id=document.getElementById("editId").value,s=spots.find(x=>x.id===id);if(!s)return;
 const name=document.getElementById("editName").value.trim(),lat=Number(document.getElementById("editLat").value),lng=Number(document.getElementById("editLng").value);
 if(!name){alert(t("nameRequired"));return;}
 if(!Number.isFinite(lat)||!Number.isFinite(lng)||lat < -90||lat > 90||lng < -180||lng > 180){alert(t("invalidCoordinates"));return;}
 if(spots.some(x=>x.id!==id&&x.name.toLowerCase()===name.toLowerCase())){alert(t("duplicate"));return;}
 s.name=name;s.lat=lat;s.lng=lng;s.category=document.getElementById("editCategory").value;s.memo=document.getElementById("editMemo").value;s.time=s.time||s.createdAt||new Date().toISOString();
 document.getElementById("editDialog").close();refreshApp();viewSpot(id);showMessage(t("updated"),"success");
}
function deleteSpot(id){if(!confirm(t("confirmDelete")))return;spots=spots.filter(s=>s.id!==id);refreshApp();}
function locateMe(){
 if(!navigator.geolocation){alert(t("locationError"));return;}
 navigator.geolocation.getCurrentPosition(pos=>{
  const lat=pos.coords.latitude,lng=pos.coords.longitude;
  if(currentLocationMarker)currentLocationMarker.setLatLng([lat,lng]);
  else currentLocationMarker=L.marker([lat,lng]).addTo(map);
  currentLocationMarker.bindPopup(currentLanguage==="ja"?"現在地":"My Location").openPopup();
  map.setView([lat,lng],16);setSearchStatus(t("locationFound"));
 },()=>alert(t("locationError")),{enableHighAccuracy:true,timeout:12000});
}

function renderSuggestions(results){
 const box=document.getElementById("searchSuggestions");box.innerHTML="";
 if(!results.length){box.classList.add("hidden");setSearchStatus(t("noResults"));return;}
 results.slice(0,7).forEach(place=>{
  const title=place.name||place.display_name.split(",")[0];
  const btn=document.createElement("button");btn.type="button";btn.className="suggestion-item";btn.setAttribute("role","option");
  btn.innerHTML=`<span class="suggestion-icon">⌖</span><span><span class="suggestion-title">${escapeHtml(title)}</span><span class="suggestion-address">${escapeHtml(place.display_name)}</span></span>`;
  btn.addEventListener("click",()=>selectSearchResult(place,title));box.appendChild(btn);
 });
 box.classList.remove("hidden");setSearchStatus(t("selectPlace"));
}
async function searchPlaces(query){
 const box=document.getElementById("searchSuggestions");
 if(query.trim().length<2){box.classList.add("hidden");setSearchStatus(t("searchTooShort"));return;}
 setSearchStatus(t("searching"));
 // Respect Nominatim's public service usage policy by spacing requests.
 const wait=Math.max(0,1100-(Date.now()-lastSearchAt));
 if(wait)await new Promise(resolve=>setTimeout(resolve,wait));
 lastSearchAt=Date.now();
 try{
  const url=new URL(NOMINATIM_URL);url.searchParams.set("q",query);url.searchParams.set("format","jsonv2");
  url.searchParams.set("addressdetails","1");url.searchParams.set("limit","7");url.searchParams.set("accept-language",currentLanguage==="ja"?"ja":"en");
  const response=await fetch(url.toString(),{headers:{Accept:"application/json"}});
  if(!response.ok)throw new Error("Search service returned "+response.status);
  const results=await response.json();renderSuggestions(results);
 }catch(error){console.error(error);box.classList.add("hidden");setSearchStatus(t("searchFailed"));}
}
function selectSearchResult(place,title){
 const lat=Number(place.lat),lng=Number(place.lon);if(!Number.isFinite(lat)||!Number.isFinite(lng))return;
 selectedPlace={name:title,displayName:place.display_name,lat,lng};
 document.getElementById("selectedPlaceName").textContent=title;
 document.getElementById("selectedPlaceAddress").textContent=place.display_name;
 document.getElementById("selectedLat").textContent=lat.toFixed(6);
 document.getElementById("selectedLng").textContent=lng.toFixed(6);
 document.getElementById("selectedPlaceCard").classList.remove("hidden");
 document.getElementById("placeSearchInput").value=title;
 document.getElementById("searchSuggestions").classList.add("hidden");
 if(searchResultMarker)map.removeLayer(searchResultMarker);
 searchResultMarker=L.marker([lat,lng]).addTo(map).bindPopup(`<b>${escapeHtml(title)}</b><br>${escapeHtml(place.display_name)}`).openPopup();
 map.setView([lat,lng],16);
 const destination=encodeURIComponent(`${lat},${lng}`);
 document.getElementById("directionsLink").href=`https://www.google.com/maps/dir/?api=1&destination=${destination}`;
 setSearchStatus(t("selectPlace"));
}
function clearPlaceSearch(){
 document.getElementById("placeSearchInput").value="";
 document.getElementById("searchSuggestions").classList.add("hidden");
 document.getElementById("selectedPlaceCard").classList.add("hidden");
 if(searchResultMarker){map.removeLayer(searchResultMarker);searchResultMarker=null;}
 selectedPlace=null;setSearchStatus(t("searchHint"));
}
function saveSelectedPlace(){
 if(!selectedPlace)return;
 const ok=addSpot({name:selectedPlace.name,lat:selectedPlace.lat,lng:selectedPlace.lng,category:"Other",memo:selectedPlace.displayName});
 if(ok){showMessage(t("spotSaved"),"success");}
}

function exportData(){
 const backup={app:"QR MAP PRO",version:2,exportedAt:new Date().toISOString(),spots:spots.map(s=>({id:s.id,name:s.name,lat:s.lat,lng:s.lng,time:s.time||s.createdAt||new Date().toISOString(),category:s.category||"Other",memo:s.memo||""}))};
 const blob=new Blob([JSON.stringify(backup,null,2)],{type:"application/json"});
 const url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download="qr-map-backup.json";a.click();URL.revokeObjectURL(url);
 document.getElementById("dataMessage").textContent=t("backupDone");
}
async function importData(file){
 if(!file)return;
 try{
  const data=JSON.parse(await file.text()),incoming=Array.isArray(data)?data:data.spots;
  if(!Array.isArray(incoming))throw new Error("Invalid JSON");
  let added=0;
  incoming.forEach(item=>{
   if(!item||typeof item.name!=="string")return;
   const parsed=parseQrText(`${item.name},${item.lat},${item.lng}`);
   if(!parsed||spots.some(s=>s.name.trim().toLowerCase()===parsed.name.toLowerCase()))return;
   spots.push({id:typeof item.id==="string"&&item.id?item.id:createId(),name:parsed.name,
    lat:parsed.lat,lng:parsed.lng,time:item.time||item.createdAt||new Date().toISOString(),
    category:item.category||"Other",memo:item.memo||""});
   added++;
  });
  refreshApp();document.getElementById("dataMessage").textContent=added+t("imported");
 }catch(e){console.error(e);document.getElementById("dataMessage").textContent=t("importError");}
}
function clearAll(){if(!confirm(t("confirmClear")))return;spots=[];refreshApp();}
function changeLanguage(lang){
 if(!translations[lang])return;currentLanguage=lang;localStorage.setItem(LANG_KEY,lang);document.documentElement.lang=lang;
 document.querySelectorAll("[data-i18n]").forEach(el=>{const key=el.dataset.i18n;if(t(key)!==key)el.textContent=t(key);});
 document.querySelectorAll("[data-i18n-placeholder]").forEach(el=>el.placeholder=t(el.dataset.i18nPlaceholder));
 renderList();updateStats();if(selectedPlace)setSearchStatus(t("selectPlace"));else setSearchStatus(t("searchHint"));
}

function bindEvents(){
 document.getElementById("languageSelect").addEventListener("change",e=>changeLanguage(e.target.value));
 document.getElementById("startCameraBtn").addEventListener("click",startCamera);
 document.getElementById("stopCameraBtn").addEventListener("click",stopCamera);
 document.getElementById("qrFile").addEventListener("change",e=>{scanImage(e.target.files[0]);e.target.value="";});
 document.getElementById("manualForm").addEventListener("submit",e=>{e.preventDefault();const input=document.getElementById("manualQr");if(addSpotFromText(input.value))input.value="";});
 document.getElementById("searchInput").addEventListener("input",renderList);
 document.getElementById("categoryFilter").addEventListener("change",renderList);
 document.getElementById("spotList").addEventListener("click",e=>{const b=e.target.closest("button[data-action]");if(!b)return;const {id,action}=b.dataset;if(action==="view")viewSpot(id);if(action==="edit")editSpot(id);if(action==="delete")deleteSpot(id);});
 document.getElementById("editForm").addEventListener("submit",saveEdit);
 document.getElementById("cancelEdit").addEventListener("click",()=>document.getElementById("editDialog").close());
 document.getElementById("locateBtn").addEventListener("click",locateMe);
 document.getElementById("exportBtn").addEventListener("click",exportData);
 document.getElementById("importFile").addEventListener("change",e=>{importData(e.target.files[0]);e.target.value="";});
 document.getElementById("clearBtn").addEventListener("click",clearAll);
 document.getElementById("mapLayerSelect").addEventListener("change",e=>changeMapLayer(e.target.value));
 const searchInput=document.getElementById("placeSearchInput");
 const runPlaceSearch=()=>searchPlaces(searchInput.value.trim());
 document.getElementById("searchPlaceBtn").addEventListener("click",runPlaceSearch);
 searchInput.addEventListener("keydown",e=>{
  if(e.key==="Enter"){e.preventDefault();runPlaceSearch();}
  if(e.key==="Escape")document.getElementById("searchSuggestions").classList.add("hidden");
 });
 document.getElementById("clearPlaceSearch").addEventListener("click",clearPlaceSearch);
 document.getElementById("closeSelectedPlace").addEventListener("click",()=>document.getElementById("selectedPlaceCard").classList.add("hidden"));
 document.getElementById("addSelectedPlaceBtn").addEventListener("click",saveSelectedPlace);
 document.addEventListener("click",e=>{if(!e.target.closest(".place-search-wrap"))document.getElementById("searchSuggestions").classList.add("hidden");});
 window.addEventListener("beforeunload",()=>{if(qrScanner&&qrScanner.isScanning)qrScanner.stop().catch(()=>{});});
}
document.addEventListener("DOMContentLoaded",()=>{
 loadSpots();initMap();bindEvents();
 document.getElementById("languageSelect").value=currentLanguage;
 changeLanguage(currentLanguage);renderMarkers();renderList();updateStats();
});
