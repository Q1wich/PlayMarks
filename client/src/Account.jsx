import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { createClient } from '@supabase/supabase-js';
import { request } from './services.js';

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
const auth = /^https:\/\/[a-z0-9]{20}\.supabase\.co\/?$/.test(url ?? '') &&
    /^sb_publishable_[A-Za-z0-9_-]+$/.test(key ?? '') ? createClient(url, key) : null;
const Account = createContext(null);

export function AccountProvider({ children }) {
    const [session, setSession] = useState(undefined);
    const [stored, setStored] = useState(null);
    const [revision, setRevision] = useState(0);
    const token = session?.access_token;
    const reload = useCallback(() => setRevision(value => value + 1), []);

    useEffect(() => {
        if (!auth) { setSession(null); return; }
        const { data } = auth.auth.onAuthStateChange((_event, current) => setSession(current));
        return () => data.subscription.unsubscribe();
    }, []);

    useEffect(() => {
        if (!token) return;
        const controller = new AbortController();
        request('/api/profile', { token, signal: controller.signal }).then(
            async profile => {
                const me=await request('/api/account/me',{token,signal:controller.signal}).catch(()=>null);
                if (!controller.signal.aborted) setStored({ token, revision, status:'ready',
                    profile:me?.id===profile.id?{...profile,...me}:profile });
            },
            error => {
                if (controller.signal.aborted) return;
                let status = 'unavailable';
                if (error.code === 'profile_required') status = 'incomplete';
                if (error.status === 401) status = 'expired';
                setStored({ token, revision, status });
            },
        );
        return () => controller.abort();
    }, [token, revision]);

    const state = session === undefined ? { status: 'loading' }
        : !token ? { status: 'guest' }
        : stored?.token === token && stored?.revision === revision ? stored
        : { status: 'loading' };

    async function enter(email, password, register) {
        if (!auth) throw new Error('Auth configuration unavailable.');
        const result = register ? await auth.auth.signUp({ email, password })
            : await auth.auth.signInWithPassword({ email, password });
        if (result.error) throw result.error;
        if (result.data.session) setSession(result.data.session);
        return result.data.session;
    }
    async function signOut() {
        if (auth) {
            const { error } = await auth.auth.signOut({ scope: 'local' });
            if (error) throw error;
        }
        setSession(null);
        setStored(null);
    }
    async function complete(nickname, explicitToken = token) {
        const profile = await request('/api/profile', { token: explicitToken, nickname });
        reload();
        return profile;
    }

    return <Account.Provider value={{ ...state, configured: !!auth, token, enter, signOut, complete, reload }}>
        {children}
    </Account.Provider>;
}

export const useAccount = () => useContext(Account);
