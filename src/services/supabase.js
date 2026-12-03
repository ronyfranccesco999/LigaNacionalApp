import { createClient } from '@supabase/supabase-js';
import AsyncStorage from '@react-native-async-storage/async-storage';
import 'react-native-url-polyfill/auto';
import { Platform } from 'react-native';

const SUPABASE_URL = 'https://fzsslrjywpwztqlflznr.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_yD12QPQsXQ3LTioLFCdBOw_iMhihPNL';

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: Platform.OS === 'web',
    ...(Platform.OS === 'web' ? {} : { storage: AsyncStorage }),
  },
});