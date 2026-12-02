import { ApiDataProvider } from '@/services/apiData.service';
import type { IDataProvider } from '@/services/types';

class DataServiceFactory {
  private static instance: IDataProvider;

  /**
   * Returns the singleton IDataProvider instance for application services and stores.
   */
  public static getInstance(): IDataProvider {
    if (!DataServiceFactory.instance) {
      DataServiceFactory.instance = new ApiDataProvider();
    }
    return DataServiceFactory.instance;
  }
}

export const dataService = DataServiceFactory.getInstance();
