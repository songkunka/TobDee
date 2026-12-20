import {beforeEach, afterEach, expect, it, vi} from 'vitest';
import {GET,POST} from '@/app/api/v1/my-surveys/[id]/publish/route';
import {PUT} from '@/app/api/v1/my-surveys/[id]/targeting/route';
import {POST as topup} from '@/app/api/v1/my-surveys/[id]/topup/route';
import {POST as decide} from '@/app/api/v1/admin/projects/[id]/decision/route';
import {satangFromInput} from '@/modules/surveys/publication';

const {from,rpc,getUser} = vi.hoisted(()=>({from:vi.fn(),rpc:vi.fn(),getUser:vi.fn()}));
vi.mock('@/lib/supabase/v1',()=>({
  createSupabaseServerClient:()=>({auth:{getUser},from}),
  createSupabaseAdminClient:()=>({from,rpc}),
}));
vi.mock('@/modules/audit/service',()=>({recordAuditLog:vi.fn()}));
const id='91d0a9c8-ca26-4a40-a9d5-ff909e11900f';
const context={params: Promise.resolve({id})};
const updatedAt='2026-12-20T10:00:00+00:00';
const snapshot={versionId:id,updatedAt,required:4050,action:'publish'};
const endpoint='http://localhost/api/v1/my-surveys/'+id+'/publish';
const req=(body:unknown)=>new Request(endpoint,{method:'POST',body:JSON.stringify(body),headers:{'Idempotency-Key':'test'}});
const check=async()=> (await (await GET(new Request(endpoint),context)).json()).data;
const settings={versionId:id,updatedAt,criteria_json:{gender:'female'},quotas:[{target_count:3,label:'group'}],rewardSatang:1000};
const data:Record<string,unknown>={};
beforeEach(()=>{
  vi.resetAllMocks();
  vi.stubEnv('APP_ENV','sandbox');
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL','http://127.0.0.1:54321');
  getUser.mockResolvedValue({data:{user:{id:'owner'}}});
  Object.assign(data,{
    research_projects:{id,owner_id:'owner',status:'FUNDING_REQUIRED',is_first_project:true},
    surveys:{id},survey_versions:{id,updated_at:updatedAt,status:'DRAFT',consent_content_snapshot:'Yes',
      reward_satang_snapshot:1000,platform_fee_satang_snapshot:350,total_cost_per_response_satang:1350},
    ethics_policies:{required_doc_types:[]},survey_sections:[{id}],ethics_documents:[],
    quotas:[{target_count:3,criteria_json:{},completed_count:0}],project_wallets:{available_satang:4050},
    admin_project_reviews:{decision:'APPROVED_FOR_PLATFORM',admin_id:'admin'},user_roles:{role:'admin'},
  });
  from.mockImplementation((table:string)=>{
    const chain={select:vi.fn().mockReturnThis(),eq:vi.fn().mockReturnThis(),order:vi.fn().mockReturnThis(),
      limit:vi.fn().mockReturnThis(),in:vi.fn().mockReturnThis(),maybeSingle:vi.fn().mockReturnThis(),
      throwOnError:vi.fn().mockReturnThis(),data:data[table]??null,count:1};
    return chain;
  });
  rpc.mockImplementation((_name,args)=>({data:args.p_status??{versionId:id}}));
});
afterEach(()=>vi.unstubAllEnvs());
it('requires owner and sign-in before privileged actions',async()=>{
  getUser.mockResolvedValueOnce({data:{user:null}});
  expect((await GET(new Request(endpoint),context)).status).toBe(401);
  data.research_projects=null;
  expect((await POST(req(snapshot),context)).status).toBe(404);
  expect((await PUT(req(settings),context)).status).toBe(404);
  expect((await topup(req({amount_satang:500}),context)).status).toBe(404);
  expect(rpc).not.toHaveBeenCalled();
});
it('rejects owner self approval even with admin role',async()=>{
  expect((await decide(req({decision:'APPROVED_FOR_PLATFORM',reason:'ok!',survey_version_id:id}),context)).status).toBe(403);
});
it('disables writes on hosted databases',async()=>{
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL','https://example.invalid');
  expect((await check()).sandbox).toBe(false);
  expect((await POST(req(snapshot),context)).status).toBe(503);
  expect((await PUT(req(settings),context)).status).toBe(503);
  expect((await topup(req({amount_satang:500}),context)).status).toBe(503);
  expect(rpc).not.toHaveBeenCalled();
});
it('validates quota, filters, satang and stale draft',async()=>{
  expect(satangFromInput('1.15')).toBe(115);
  expect(satangFromInput('1.001')).toBeNull();
  expect((await PUT(req({...settings,criteria_json:{province:'unknown'}}),context)).status).toBe(400);
  expect((await PUT(req(settings),context)).status).toBe(200);
  expect(rpc).toHaveBeenCalledWith('configure_sandbox_survey',expect.objectContaining({p_actor:'owner',p_target:3,p_reward:1000}));
  expect((await POST(req({...snapshot,updatedAt:'old'}),context)).status).toBe(409);
  data.quotas=[];
  expect((await check()).blockers).toContain('MISSING_QUOTA');
  expect((await POST(req({...snapshot,required:0}),context)).status).toBe(422);
});
it('does not count pending or expired documents as approvals',async()=>{
  data.ethics_policies={requires_ec_irb:true,required_doc_types:['consent_form']};
  data.ethics_documents=[{doc_type:'consent_form',status:'VERIFIED',expiry_date:'2020-01-01'}];
  expect((await check()).documents[0].status).toBe('EXPIRED');
  data.ethics_documents=[{doc_type:'consent_form',status:'UPLOADED'}];
  expect((await check()).blockers).toContain('DOCUMENTS');
  expect((await POST(req(snapshot),context)).status).toBe(422);
  expect(rpc).not.toHaveBeenCalled();
});
it('allows submission for review without granting approval or reserving funds',async()=>{
  data.research_projects={id,owner_id:'owner',status:'DRAFT',is_first_project:true};
  data.admin_project_reviews=null;
  data.project_wallets=null;
  expect((await check()).blockers).toEqual(['ADMIN_REVIEW_REQUIRED','INSUFFICIENT_PROJECT_FUNDING']);
  expect((await POST(req(snapshot),context)).status).toBe(422);
  expect((await POST(req({...snapshot,action:'review'}),context)).status).toBe(200);
  expect(rpc).toHaveBeenCalledWith('publish_sandbox_survey',expect.objectContaining({p_status:'ADMIN_REVIEW'}));
});
it('rechecks budget and only reports success after atomic publication',async()=>{
  expect((await check()).required).toBe(4050);
  rpc.mockResolvedValueOnce({error:{message:'conflict'}});
  expect((await POST(req(snapshot),context)).status).toBe(409);
  expect((await POST(req(snapshot),context)).status).toBe(200);
  expect(rpc).toHaveBeenCalledWith('publish_sandbox_survey',expect.objectContaining({p_required:4050,p_status:'PUBLISHED'}));
});
