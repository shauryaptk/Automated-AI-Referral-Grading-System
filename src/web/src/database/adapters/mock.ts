import type { 
  IDatabase,
  IAuthProvider,
  IRequestsProvider,
  IMicroservicesProvider,
  IGradingProvider,
  IReferralChangesProvider,
  IUserWhitelistProvider,
  AuthUser,
  AuthSession,
  AuthStateChangeCallback,
  AuthSubscription
} from '../interfaces';
import { NotFoundError } from '../interfaces';
import type { 
  ReferralChangeHistory 
} from '../../types/dashboard.types';
import type { Request, GradingLog, UserWhitelist } from '../../types';

const mockUser: AuthUser = {
  id: 'mock-user-123',
  email: 'mock@example.com',
  name: 'Mock User',
};

const mockSession: AuthSession = {
  user: mockUser,
  access_token: 'mock-access-token',
  refresh_token: 'mock-refresh-token',
  expires_at: Date.now() + 3600000,
};

const mockRequests: Request[] = [
  {
    id: '52d8dbed-e7dc-4d96-a462-ebe2eff6566a',
    created_at: '2025-10-09T04:13:15.325088+00:00',
  },
  {
    id: '713d773e-f895-4c28-87e7-5fa5373d3383',
    created_at: '2025-10-09T04:21:55.046738+00:00',
  },
  {
    id: '435a4d18-6252-48af-a8cf-6719d09bedad',
    created_at: '2025-10-09T05:49:37.620356+00:00',
  },
  {
    id: '35a8ee4f-b241-4b27-8fba-d5c365da4417',
    created_at: '2025-10-09T07:36:05.073287+00:00',
  },
  {
    id: '9a82235f-0207-4577-a81d-06a5585cb119',
    created_at: '2025-10-09T07:54:11.167478+00:00',
  },
  {
    id: 'd0a4b4f6-6ece-4660-8b99-2bbf55bdf7a0',
    created_at: '2025-10-09T09:20:26.6482+00:00',
  },
];

const mockMicroserviceData = [
  {
    id: 'fc31c0f9-5425-4da9-861c-205f9d76af66',
    request_id: '52d8dbed-e7dc-4d96-a462-ebe2eff6566a',
    microservice: '[Extraction]',
    status: '[ENTERING]',
    created_at: '2025-10-09T04:13:18.346876+00:00',
  },
  {
    id: '70654a5c-664e-4abd-aa80-37fc0aa2ddcd',
    request_id: '52d8dbed-e7dc-4d96-a462-ebe2eff6566a',
    microservice: '[Extraction]',
    status: '[LEAVING]',
    created_at: '2025-10-09T04:13:25.390714+00:00',
  },
  {
    id: '2f6bf369-7803-418e-94f2-b14946e2632e',
    request_id: '52d8dbed-e7dc-4d96-a462-ebe2eff6566a',
    microservice: '[Grading]',
    status: '[ENTERING]',
    created_at: '2025-10-09T04:13:25.526539+00:00',
  },
  {
    id: '13cde9b8-40b6-4f56-85eb-f1e29c88e713',
    request_id: '52d8dbed-e7dc-4d96-a462-ebe2eff6566a',
    microservice: '[Grading]',
    status: '[LEAVING]',
    created_at: '2025-10-09T04:14:16.330565+00:00',
  },
  {
    id: 'a4849d19-16b5-4fae-ab94-332e234b0a6f',
    request_id: '52d8dbed-e7dc-4d96-a462-ebe2eff6566a',
    microservice: '[Reporting]',
    status: '[ENTERING]',
    created_at: '2025-10-09T04:14:16.477587+00:00',
  },
  {
    id: '65e43a44-ff56-405a-9f0d-23edd6f1143f',
    request_id: '52d8dbed-e7dc-4d96-a462-ebe2eff6566a',
    microservice: '[Reporting]',
    status: '[LEAVING]',
    created_at: '2025-10-09T04:14:17.849615+00:00',
  },
  {
    id: '0eae8ae9-7871-4a1d-9f29-690411b43de2',
    request_id: '713d773e-f895-4c28-87e7-5fa5373d3383',
    microservice: '[Extraction]',
    status: '[ENTERING]',
    created_at: '2025-10-09T04:22:00.829493+00:00',
  },
  {
    id: '25abdc7f-250f-4d24-8dd3-76a5ad15dd65',
    request_id: '713d773e-f895-4c28-87e7-5fa5373d3383',
    microservice: '[Extraction]',
    status: '[LEAVING]',
    created_at: '2025-10-09T04:22:28.138245+00:00',
  },
  {
    id: 'f4904009-fe4a-4554-af51-9d38cbbf65bd',
    request_id: '713d773e-f895-4c28-87e7-5fa5373d3383',
    microservice: '[Grading]',
    status: '[ENTERING]',
    created_at: '2025-10-09T04:22:28.58995+00:00',
  },
  {
    id: '93c512ab-534b-49e4-ad41-356a2263f36c',
    request_id: '713d773e-f895-4c28-87e7-5fa5373d3383',
    microservice: '[Grading]',
    status: '[LEAVING]',
    created_at: '2025-10-09T04:25:09.972225+00:00',
  },
  {
    id: 'f808d714-af20-4fb6-b4e2-9abe662d9e4c',
    request_id: '713d773e-f895-4c28-87e7-5fa5373d3383',
    microservice: '[Reporting]',
    status: '[ENTERING]',
    created_at: '2025-10-09T04:25:10.325055+00:00',
  },
  {
    id: 'b73d7d3b-2e04-49f8-a008-48005f967b4b',
    request_id: '713d773e-f895-4c28-87e7-5fa5373d3383',
    microservice: '[Reporting]',
    status: '[LEAVING]',
    created_at: '2025-10-09T04:25:10.697167+00:00',
  },
  {
    id: 'bd329be7-0906-4e48-95c9-d8b24ab65747',
    request_id: '435a4d18-6252-48af-a8cf-6719d09bedad',
    microservice: '[Extraction]',
    status: '[ENTERING]',
    created_at: '2025-10-09T05:49:50.584153+00:00',
  },
  {
    id: '6d70f75a-2924-4b78-9ebb-96025cb71e3f',
    request_id: '435a4d18-6252-48af-a8cf-6719d09bedad',
    microservice: '[Extraction]',
    status: '[FAILED]',
    created_at: '2025-10-09T05:52:03.548936+00:00',
  },
];

const mockGradingLogs: GradingLog[] = [
  {
    id: '4',
    request_id: '52d8dbed-e7dc-4d96-a462-ebe2eff6566a',
    model: 'qwen3:0.6b',
    ruleset: undefined,
    output: '{\n  "eligibility_grade": "Accept",\n  "priority_grade": "P1 - Urgent",\n  "reasoning": "Patient presents with acute chest pain and positive troponin levels indicating potential myocardial infarction. Immediate cardiology consultation required. All clinical criteria for urgent referral are met including symptom onset within 12 hours, ECG changes consistent with STEMI, and elevated cardiac biomarkers.",\n  "total_score": 92\n}',
    created_at: '2025-10-09T04:14:15.530612+00:00',
  },
  {
    id: '5',
    request_id: '713d773e-f895-4c28-87e7-5fa5373d3383',
    model: 'qwen3:1.7b',
    ruleset: 'bariatric_surgery_v1',
    output: '{\n  "eligibility_grade": "Accept",\n  "priority_grade": "P1 - Urgent",\n  "total_score": 18,\n  "reasoning": "The patient meets the BMI ≥40.0 criterion (10 pts) and has significant comorbidities (5 pts) including rapidly worsening symptoms. Patient shows good psychological insight and readiness for surgery, adding 3 points. Total score of 18 qualifies for P1-Urgent classification."\n}',
    created_at: '2025-10-09T04:25:09.559319+00:00',
  },
  {
    id: '22',
    request_id: '435a4d18-6252-48af-a8cf-6719d09bedad',
    model: 'qwen2.5:3b',
    ruleset: '',
    output: '{\n  "eligibility_grade": "Accept",\n  "priority_grade": "P2-Semi-urgent",\n  "reasoning": "The patient is a 39-year-old male with severe obesity (BMI 47.8 kg/m²) and multiple comorbidities including acute coronary syndrome, obstructive sleep apnea, type 2 diabetes, hypertension, dyslipidemia, and fatty liver disease. Given the complexity of his case and potential for significant morbidity if not managed appropriately, a semi-urgent priority is assigned."\n}',
    created_at: '2025-10-09T05:54:20.775416+00:00',
  },
  {
    id: 'ad7f2e5h-bg4c-6h6d-e8f9-cgah1i2j3k4l',
    request_id: '550e8400-e29b-41d4-a716-446655440006',
    model: 'gpt-4-turbo',
    ruleset: 'nz_health_referrals_v2.3',
    output: JSON.stringify({
      eligibility_grade: 'Manual Review',
      priority_grade: 'P2',
      reasoning: 'Complex case involving 78-year-old patient with multiple comorbidities including diabetes, COPD, and recent stroke. Requesting neurology follow-up for cognitive assessment. While clinical indicators suggest possible vascular dementia, the interaction between multiple conditions and recent medication changes makes this case require manual clinical review to determine most appropriate referral pathway.',
      total_score: 65,
      criteria_analysis: {
        'symptom_severity': 'moderate',
        'clinical_urgency': 'semi-urgent',
        'diagnostic_certainty': 'moderate',
        'resource_availability': 'standard'
      },
      missing_information: [
        'Recent cognitive testing results',
        'Current medication list',
        'Family history of dementia'
      ]
    }),
    created_at: new Date(Date.now() - 259200000).toISOString(),
  },
  {
    id: 'be8g3f6i-ch5d-7i7e-f9ga-dh1b2i3j4k5m',
    request_id: '550e8400-e29b-41d4-a716-446655440002',
    model: 'gpt-4o',
    ruleset: 'nz_health_referrals_v2.3',
    output: JSON.stringify({
      eligibility_grade: 'Accept',
      priority_grade: 'P3',
      reasoning: 'Patient with well-controlled Type 2 diabetes requesting endocrinology referral for insulin pump consideration. Current HbA1c 7.2%, no recent hypoglycemic episodes. While referral is appropriate for pump assessment, clinical stability allows for routine appointment scheduling.',
      total_score: 68,
      criteria_analysis: {
        'symptom_severity': 'low',
        'clinical_urgency': 'routine',
        'diagnostic_certainty': 'high',
        'resource_availability': 'standard'
      },
      missing_information: null
    }),
    created_at: new Date(Date.now() - 345600000).toISOString(),
  },
  {
    id: 'cf9h4g7j-di6e-8j8f-gagb-ei2c3j4k5l6n',
    request_id: '550e8400-e29b-41d4-a716-446655440001',
    model: 'gpt-3.5-turbo',
    ruleset: 'nz_health_referrals_v2.2',
    output: JSON.stringify({
      eligibility_grade: 'Manual Review',
      priority_grade: 'P1',
      reasoning: 'Pediatric case: 8-year-old with recurrent seizures despite medication compliance. Mother reports episodes increasing in frequency over past 2 weeks. Current on carbamazepine and sodium valproate. Requires urgent pediatric neurology assessment due to breakthrough seizures in child.',
      total_score: 88,
      criteria_analysis: {
        'symptom_severity': 'high',
        'clinical_urgency': 'urgent',
        'diagnostic_certainty': 'high',
        'resource_availability': 'pediatric_specialist_required'
      },
      missing_information: [
        'Recent EEG results',
        'Drug level monitoring results'
      ]
    }),
    created_at: new Date(Date.now() - 432000000).toISOString(),
  },
];

const mockChangeHistory: ReferralChangeHistory[] = [
  {
    id: 'b5e55ce3-744d-4408-ac02-a92a780d4739',
    referral_id: 4,
    request_id: '52d8dbed-e7dc-4d96-a462-ebe2eff6566a',
    changed_by: 'quaidsageo@gmail.com',
    change_type: 'edit',
    field_name: 'eligibility_grade',
    old_value: 'Accept',
    new_value: 'Decline',
    change_reason: 'Not a good response from LLM',
    created_at: '2025-10-09T11:51:44.092837+00:00',
  },
  {
    id: 'ab069d9b-66d7-45c2-b929-6d2191cd69ce',
    referral_id: 4,
    request_id: '52d8dbed-e7dc-4d96-a462-ebe2eff6566a',
    changed_by: 'quaidsageo@gmail.com',
    change_type: 'edit',
    field_name: 'priority_grade',
    old_value: 'P2 - Semi-urgent',
    new_value: 'N/A',
    change_reason: 'Not a good response from LLM',
    created_at: '2025-10-09T11:51:44.092837+00:00',
  },
  {
    id: '3c3172eb-9d64-4ec8-b372-f3cd3c7456a9',
    referral_id: 4,
    request_id: '52d8dbed-e7dc-4d96-a462-ebe2eff6566a',
    changed_by: 'youjia.xuu@gmail.com',
    change_type: 'edit',
    field_name: 'eligibility_grade',
    old_value: 'Accept',
    new_value: 'Decline',
    change_reason: 'Inadequate reasoning and information, must reassess',
    created_at: '2025-10-09T12:51:48.635625+00:00',
  },
];

const mockWhitelist: UserWhitelist[] = [
  {
    id: 1,
    email: 'quaidsageo@gmail.com',
    role: 'admin',
    is_active: true,
    created_at: '2025-10-01T00:00:00+00:00',
    notes: 'System administrator',
    status: 'active'
  },
  {
    id: 2,
    email: 'youjia.xuu@gmail.com',
    role: 'clinician',
    is_active: true,
    created_at: '2025-10-01T00:00:00+00:00',
    notes: 'Senior clinician',
    status: 'active'
  },
  {
    id: 3,
    email: 'mock@example.com',
    role: 'clinician',
    is_active: true,
    created_at: '2025-10-01T00:00:00+00:00',
    notes: 'Mock user for testing',
    status: 'active'
  },
  {
    id: 4,
    email: 'inactive@example.com',
    role: 'clinician',
    is_active: false,
    created_at: '2025-10-01T00:00:00+00:00',
    notes: 'Inactive user',
    status: 'inactive'
  }
];

class MockAuthProvider implements IAuthProvider {
  private isSignedIn: boolean = true;
  private callbacks: AuthStateChangeCallback[] = [];

  async getSession() {
    await this.simulateDelay();
    return {
      data: {
        session: this.isSignedIn ? mockSession : null
      }
    };
  }

  onAuthStateChange(callback: AuthStateChangeCallback) {
    this.callbacks.push(callback);
    
    const subscription: AuthSubscription = {
      unsubscribe: () => {
        const index = this.callbacks.indexOf(callback);
        if (index > -1) {
          this.callbacks.splice(index, 1);
        }
      }
    };

    return { data: { subscription } };
  }

  async signOut() {
    await this.simulateDelay();
    this.isSignedIn = false;
    this.callbacks.forEach(callback => callback('SIGNED_OUT', null));
  }

  async signInWithOtp(options: { 
    email: string; 
    options?: { 
      emailRedirectTo?: string; 
      [key: string]: any; 
    }; 
  }) {
    await this.simulateDelay();
    console.log(`Mock: OTP sent to ${options.email}`);
    
    setTimeout(() => {
      this.isSignedIn = true;
      this.callbacks.forEach(callback => callback('SIGNED_IN', mockSession));
    }, 2000);
  }

  private async simulateDelay() {
    await new Promise(resolve => setTimeout(resolve, 100));
  }
}

class MockRequestsProvider implements IRequestsProvider {
  async fetchRequests(): Promise<Request[]> {
    await this.simulateDelay();
    return [...mockRequests];
  }

  async getTotalRequestsCount(): Promise<number> {
    await this.simulateDelay();
    return mockRequests.length;
  }

  private async simulateDelay() {
    await new Promise(resolve => setTimeout(resolve, 200));
  }
}

class MockMicroservicesProvider implements IMicroservicesProvider {
  async fetchMicroserviceData(): Promise<any[]> {
    await this.simulateDelay();
    return [...mockMicroserviceData];
  }

  private async simulateDelay() {
    await new Promise(resolve => setTimeout(resolve, 150));
  }
}

class MockGradingProvider implements IGradingProvider {
  private gradingLogs: GradingLog[] = [...mockGradingLogs];

  async fetchGradingLogs(): Promise<GradingLog[]> {
    await this.simulateDelay();
    return [...this.gradingLogs];
  }

  async updateGradingLog(id: number, updatedData: Record<string, unknown>): Promise<void> {
    await this.simulateDelay();
    
    const logIndex = this.gradingLogs.findIndex(log => parseInt(log.id) === id);
    if (logIndex === -1) {
      throw new NotFoundError(`Grading log with id ${id} not found`);
    }

    this.gradingLogs[logIndex] = {
      ...this.gradingLogs[logIndex],
      ...updatedData,
    };
  }

  async getGradingLogById(id: number): Promise<GradingLog> {
    await this.simulateDelay();
    
    const log = this.gradingLogs.find(log => parseInt(log.id) === id);
    if (!log) {
      throw new NotFoundError(`Grading log with id ${id} not found`);
    }

    return { ...log };
  }

  private async simulateDelay() {
    await new Promise(resolve => setTimeout(resolve, 100));
  }
}

class MockReferralChangesProvider implements IReferralChangesProvider {
  private changes: ReferralChangeHistory[] = [...mockChangeHistory];

  async insertChanges(changes: Array<{
    referral_id: number;
    changed_by: string;
    change_type: 'edit';
    field_name: 'eligibility_grade' | 'priority_grade' | 'reasoning' | 'description';
    old_value: string | null;
    new_value: string | null;
    change_reason?: string;
  }>): Promise<void> {
    await this.simulateDelay();
    
    const newChanges: ReferralChangeHistory[] = changes.map((change, index) => {
      const requestIdMap: Record<string, string> = {
        '4': '52d8dbed-e7dc-4d96-a462-ebe2eff6566a',
        '5': '713d773e-f895-4c28-87e7-5fa5373d3383',
        '22': '435a4d18-6252-48af-a8cf-6719d09bedad',
        '746293815': '35a8ee4f-b241-4b27-8fba-d5c365da4417',
        '850943726': '9a82235f-0207-4577-a81d-06a5585cb119',
        '963147280': 'd0a4b4f6-6ece-4660-8b99-2bbf55bdf7a0',
      };
      
      const request_id = requestIdMap[change.referral_id.toString()] || '550e8400-e29b-41d4-a716-446655440001';
      
      return {
        id: `change-${Date.now()}-${index}`,
        ...change,
        request_id,
        created_at: new Date().toISOString(),
        change_reason: change.change_reason || null,
      };
    });

    this.changes.unshift(...newChanges);
  }

  async getReferralChangeHistory(referralId: number): Promise<ReferralChangeHistory[]> {
    await this.simulateDelay();
    
    return this.changes.filter(change => change.referral_id === referralId);
  }

  private async simulateDelay() {
    await new Promise(resolve => setTimeout(resolve, 100));
  }
}

class MockUserWhitelistProvider implements IUserWhitelistProvider {
  private whitelist: UserWhitelist[] = [...mockWhitelist];

  async getUserWhitelist(email: string): Promise<UserWhitelist | null> {
    await this.simulateDelay();
    
    const user = this.whitelist.find(user => user.email.toLowerCase() === email.toLowerCase());
    return user || null;
  }

  async isEmailAuthorized(email: string): Promise<boolean> {
    await this.simulateDelay();
    
    const user = await this.getUserWhitelist(email);
    return user !== null && user.is_active && user.status?.toLowerCase() === 'active';
  }

  async getUserRole(email: string): Promise<string | null> {
    await this.simulateDelay();
    
    const user = await this.getUserWhitelist(email);
    return user?.role || null;
  }

  async getAllWhitelistedUsers(): Promise<UserWhitelist[]> {
    await this.simulateDelay();
    
    return [...this.whitelist];
  }

  private async simulateDelay() {
    await new Promise(resolve => setTimeout(resolve, 100));
  }
}

export class MockDatabase implements IDatabase {
  public auth: IAuthProvider;
  public requests: IRequestsProvider;
  public microservices: IMicroservicesProvider;
  public grading: IGradingProvider;
  public referralChanges: IReferralChangesProvider;
  public whitelist: IUserWhitelistProvider;

  constructor() {
    this.auth = new MockAuthProvider();
    this.requests = new MockRequestsProvider();
    this.microservices = new MockMicroservicesProvider();
    this.grading = new MockGradingProvider();
    this.referralChanges = new MockReferralChangesProvider();
    this.whitelist = new MockUserWhitelistProvider();
  }

  reset() {
    this.auth = new MockAuthProvider();
    this.requests = new MockRequestsProvider();
    this.microservices = new MockMicroservicesProvider();
    this.grading = new MockGradingProvider();
    this.referralChanges = new MockReferralChangesProvider();
    this.whitelist = new MockUserWhitelistProvider();
  }
}