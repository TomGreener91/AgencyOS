import { IDataProvider } from './types';
import { MockDataProvider } from './mockProvider';
import { FirebaseDataProvider } from './firebaseProvider';

// Configuration for data source
// Use optional chaining to safely access VITE_USE_MOCK_DATA. 
// If import.meta.env is undefined, it defaults to true (since undefined !== 'false' is true).
const USE_MOCK_DATA = (import.meta as any).env?.VITE_USE_MOCK_DATA !== 'false';

class DataServiceFactory {
  private static instance: IDataProvider;

  public static getInstance(): IDataProvider {
    if (!DataServiceFactory.instance) {
      if (USE_MOCK_DATA) {
        DataServiceFactory.instance = new MockDataProvider();
      } else {
        DataServiceFactory.instance = new FirebaseDataProvider();
      }
    }
    return DataServiceFactory.instance;
  }
}

// Export a singleton instance of the configured provider
export const dataService = DataServiceFactory.getInstance();