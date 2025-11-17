import React, { createContext, useContext, useEffect, useState } from 'react';
import { Session } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';

// --- Interfaces and Types (from your original file) ---
export const TIER_POINTS = {
  free: 0,
  premium: 1000,
  professional: 5000,
  elite: 10000
};

interface Profile {
  id: string;
  name: string;
  email: string;
  account_type: 'creator' | 'member';
  tier: 'free' | 'premium' | 'professional' | 'elite';
  loyalty_points: number;
  avatar_url: string | null;
  bio: string | null;
  joined_date: string;
  last_login: string;
}

interface SignUpData {
  name: string;
  email: string;
  password: string;
  accountType: 'creator' | 'member';
}

interface AuthContextType {
  user: Profile | null;
  session: Session | null;
  loading: boolean;
  signUp: (data: SignUpData) => Promise<void>;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  updateProfile: (updates: Partial<Profile>) => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

// --- Auth Provider Component ---
export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<Profile | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true); // Start loading as TRUE

  // Helper function to fetch user profile data
  const fetchProfile = async (userId: string) => {
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('id,name,email,account_type,tier,loyalty_points,avatar_url,bio,joined_date,last_login')
        .eq('id', userId)
        .maybeSingle();

      if (error) {
        console.error('Error fetching profile:', error);
        return null;
      }
      return data;
    } catch (error) {
      console.error('Error fetching profile:', error);
      return null;
    }
  };

  // Helper function to update the user's last login time
  const updateLastLogin = async (userId: string) => {
    try {
      await supabase
        .from('profiles')
        .update({ last_login: new Date().toISOString() })
        .eq('id', userId);
    } catch (error) {
      console.error('Error updating last login:', error);
    }
  };

  // Main useEffect hook for session management
  useEffect(() => {
    let mounted = true;

    // We rely ONLY on this listener for all session state management
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      async (event, newSession) => {
        if (!mounted) return;

        setSession(newSession);

        if (newSession?.user) {
          const profile = await fetchProfile(newSession.user.id);
          setUser(profile);
          // Only update last login on initial load or sign in event
          if (event === 'SIGNED_IN' || event === 'INITIAL_SESSION') {
            await updateLastLogin(newSession.user.id);
          }
        } else {
          setUser(null);
        }

        // Set loading to false ONLY after all asynchronous operations are complete
        setLoading(false);
      }
    );

    // Cleanup function
    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  // --- Auth Actions (signIn, signUp, signOut, updateProfile) ---

  const signUp = async (data: SignUpData) => {
    // ... (Your existing signUp logic remains the same) ...
    try {
      const { data: authData, error: signUpError } = await supabase.auth.signUp({
        email: data.email,
        password: data.password,
        options: {
          data: {
            name: data.name,
            account_type: data.accountType
          }
        }
      });

      if (signUpError) throw signUpError;

      // Note: The RLS trigger you set up should handle profile creation now,
      // but this update logic is fine to keep for extra metadata setting.
      if (authData.user) {
        await supabase
          .from('profiles')
          .update({
            account_type: data.accountType,
            name: data.name
          })
          .eq('id', authData.user.id);
        
        // Fetch the newly updated profile to set user state immediately in UI
        const profile = await fetchProfile(authData.user.id);
        setUser(profile); 
      }
    } catch (err: any) {
      console.error('Error signing up:', err);
      throw err;
    }
  };

  const signIn = async (email: string, password: string) => {
    // ... (Your existing signIn logic remains the same) ...
    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password
      });

      if (error) throw error;

      if (data.user) {
        const profile = await fetchProfile(data.user.id);
        setUser(profile);
        await updateLastLogin(data.user.id);
      }
    } catch (error: any) {
      console.error('Error signing in:', error);
      throw error;
    }
  };

  const signOut = async () => {
    // ... (Your existing signOut logic remains the same) ...
    try {
      const { error } = await supabase.auth.signOut();
      if (error) throw error;
      // State is cleared automatically by the onAuthStateChange listener when event === 'SIGNED_OUT'
    } catch (error: any) {
      console.error('Error signing out:', error);
      throw error;
    }
  };

  const updateProfile = async (updates: Partial<Profile>) => {
    // ... (Your existing updateProfile logic remains the same) ...
    if (!user) return;

    try {
      const { error } = await supabase
        .from('profiles')
        .update(updates)
        .eq('id', user.id);

      if (error) throw error;

      const updatedProfile = await fetchProfile(user.id);
      setUser(updatedProfile);
    } catch (error: any) {
      console.error('Error updating profile:', error);
      throw error;
    }
  };


  const value = {
    user,
    session,
    loading,
    signUp,
    signIn,
    signOut,
    updateProfile
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

// Hook to use the auth context
export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
