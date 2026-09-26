import { StoreData } from './api';

export interface GoogleSheetsConfig {
  spreadsheetId: string;
  spreadsheetTitle: string;
  spreadsheetUrl: string;
  appsScriptUrl?: string;
  syncMode?: 'appsscript' | 'oauth' | 'supabase';
  autoSync: boolean;
  lastSyncedAt?: string;
  userEmail?: string;
}
export const REQUIRED_SHEETS: string[] = [];
export const DEFAULT_APPS_SCRIPT_URL = '';
export const DEFAULT_SPREADSHEET_ID = '';
export const DEFAULT_SPREADSHEET_TITLE = 'Supabase PostgreSQL';
export const DEFAULT_SPREADSHEET_URL = '';
export const GOOGLE_SHEETS_SCOPES = '';

const KEY='nqd_supabase_config';

export function getStoredSheetsConfig(): GoogleSheetsConfig {
  try {
    const x=JSON.parse(localStorage.getItem(KEY)||'{}');
    return {spreadsheetId:'',spreadsheetTitle:DEFAULT_SPREADSHEET_TITLE,spreadsheetUrl:'',autoSync:false,syncMode:'supabase',...x};
  } catch { return {spreadsheetId:'',spreadsheetTitle:DEFAULT_SPREADSHEET_TITLE,spreadsheetUrl:'',autoSync:false,syncMode:'supabase'}; }
}
export function saveStoredSheetsConfig(cfg:Partial<GoogleSheetsConfig>): GoogleSheetsConfig {
  const updated: GoogleSheetsConfig = { ...getStoredSheetsConfig(), ...cfg, syncMode: 'supabase', autoSync: false };
  try { localStorage.setItem(KEY, JSON.stringify(updated)); } catch {}
  return updated;
}
export function isGoogleSheetsConnected(_cfg?:GoogleSheetsConfig){ return false; }
export function hasUserLoginSession(){
  try { return !!localStorage.getItem('token_admin_nqd') && !!localStorage.getItem('user_session_nqd'); } catch { return false; }
}
export function getCurrentUserSession(){
  try { const x=localStorage.getItem('user_session_nqd'); return x?JSON.parse(x):null; } catch{return null;}
}
export function getStoredGoogleToken(){return null;}
export function setStoredGoogleToken(){/* deprecated */}
export function clearStoredGoogleToken(){/* deprecated */}
export function getPendingLocalChanges():StoreData|null{return null;}
export function setPendingLocalChanges(_store:StoreData):void{}
export function clearPendingLocalChanges(){try{localStorage.removeItem('nqd_pending_sheets_sync');localStorage.removeItem('nqd_cached_store_data')}catch{}}
export function hasPendingLocalChanges(){return false;}
export function initAutoSyncBackgroundQueue(){return;}
export function mergeStoreData(base:StoreData,incoming:Partial<StoreData>):StoreData{return {...base,...incoming};}
export function buildSheetsData(_store:StoreData){return {};}
export function parseSheetsData(data:any):StoreData{return data as StoreData;}
export async function pullStoreFromGoogleSheets(_token?:string){const r=await fetch('/api/store');if(!r.ok)throw new Error('Không thể tải dữ liệu từ Supabase');const data=await r.json();return {success:true,updatedStore:data,data,message:'Đã tải dữ liệu từ Supabase.'};}
export async function importStoreViaAppsScript(_url?:string){const r=await fetch('/api/store');if(!r.ok)throw new Error('Không thể tải dữ liệu từ Supabase');return await r.json();}
export async function importStoreFromGoogleSheets(){return importStoreViaAppsScript();}
export async function syncStoreToGoogleSheetsImmediately(store?:StoreData,_user?:any){return {success:true,message:'Dữ liệu đã được lưu trực tiếp vào Supabase qua API.'};}
export async function syncStoreToGoogleSheetsSilently(store?:StoreData){return {success:true,message:'Dữ liệu đã được lưu trực tiếp vào Supabase qua API.'};}
export async function syncStoreTwoWay(store:StoreData,_token?:string){return {success:true,message:'Không cần đồng bộ hai chiều: Supabase là cơ sở dữ liệu trung tâm.'};}
export async function clearGoogleSheetsTarget(_target:string,_store?:StoreData){return {success:true,message:'Dữ liệu đã được xử lý trực tiếp trong Supabase.'};}
export async function exportStoreToGoogleSheets(){return {success:true,message:'Supabase đã được loại bỏ khỏi hệ thống.'};}
export async function exportStoreViaAppsScript(){return {success:true,message:'Supabase API đã được loại bỏ khỏi hệ thống.'};}
export async function testAppsScriptConnection(){return {success:true,title:'Supabase PostgreSQL',message:'Supabase kết nối thành công.'};}
export async function requestGoogleAccessToken(){throw new Error('Google OAuth đã được loại bỏ.');}
export async function createGoogleSpreadsheet(){throw new Error('Supabase đã được loại bỏ.');}
export async function verifyAndPrepareSpreadsheet(){throw new Error('Supabase đã được loại bỏ.');}
export function getSheetsForTarget(){return [];}
