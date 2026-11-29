import { LegacySystemAdapter } from './adapters/base-adapter';
import { CPGRAMSAdapter } from './adapters/cpgrams-adapter';
import { DigiLockerAdapter } from './adapters/digilocker-adapter';
import { EDistrictAdapter } from './adapters/edistrict-adapter';
import { PMKisanAdapter } from './adapters/pmkisan-adapter';

class AdapterRegistry {
  private adapters: Map<string, LegacySystemAdapter> = new Map();

  constructor() {
    this.register(new CPGRAMSAdapter());
    this.register(new DigiLockerAdapter());
    this.register(new EDistrictAdapter());
    this.register(new PMKisanAdapter());
  }

  register(adapter: LegacySystemAdapter) {
    this.adapters.set(adapter.systemId, adapter);
  }

  getAdapter(systemId: string): LegacySystemAdapter | undefined {
    return this.adapters.get(systemId);
  }

  getAllAdapters(): LegacySystemAdapter[] {
    return Array.from(this.adapters.values());
  }

  async checkAllSystemHealth() {
    const results = await Promise.all(
      this.getAllAdapters().map(async (adapter) => {
        const health = await adapter.healthCheck();
        return {
          systemId: adapter.systemId,
          systemName: adapter.systemName,
          protocol: adapter.protocol,
          status: health.status,
          latencyMs: health.latencyMs
        };
      })
    );
    return results;
  }
}

export const adapterRegistry = new AdapterRegistry();
