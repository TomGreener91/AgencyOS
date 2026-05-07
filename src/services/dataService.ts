import { IDataProvider } from './types';
import { FirebaseDataProvider } from './firebaseProvider';

class DataServiceFactory {
  private static instance: IDataProvider;

  public static getInstance(): IDataProvider {
    if (!DataServiceFactory.instance) {
      DataServiceFactory.instance = new FirebaseDataProvider();
    }
    return DataServiceFactory.instance;
  }
}

// Export a singleton instance of the configured provider
export const dataService = DataServiceFactory.getInstance();