export interface InteropEvent {
  eventId: string;
  eventType: 'GRIEVANCE_FILED' | 'APPLICATION_STATUS_UPDATED' | 'CONSENT_GRANTED' | 'SCHEME_DISBURSED' | 'SLA_BREACH_WARNING';
  sourceDepartment: string;
  targetDepartments: string[];
  payload: Record<string, any>;
  timestamp: string;
  dispatchStatus: 'DELIVERED' | 'RETRYING' | 'FAILED';
}

class InteropEventBus {
  private events: InteropEvent[] = [];

  constructor() {
    // Seed initial event history
    this.publish({
      eventType: 'APPLICATION_STATUS_UPDATED',
      sourceDepartment: 'Revenue Dept',
      targetDepartments: ['Agriculture Dept', 'Panchayat Desk'],
      payload: { uatn: 'UATN-2026-88421', step: 'Land 8A Clearance Completed' },
      dispatchStatus: 'DELIVERED'
    });
  }

  publish(event: Omit<InteropEvent, 'eventId' | 'timestamp'>): InteropEvent {
    const fullEvent: InteropEvent = {
      ...event,
      eventId: `EVT-${Date.now()}-${Math.floor(Math.random() * 899 + 100)}`,
      timestamp: new Date().toISOString()
    };
    this.events.unshift(fullEvent);
    if (this.events.length > 100) this.events.pop();
    return fullEvent;
  }

  getEvents(limit: number = 20): InteropEvent[] {
    return this.events.slice(0, limit);
  }
}

export const interopEventBus = new InteropEventBus();
