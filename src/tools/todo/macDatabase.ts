import {NativeModules} from 'react-native';
import type {Database} from './core/database';

const {SqliteModule} = NativeModules;

export const macDatabase: Database = {
  query: (sql, params = []) => SqliteModule.query(sql, params),
  runBatch: statements => SqliteModule.runBatch(statements),
};
