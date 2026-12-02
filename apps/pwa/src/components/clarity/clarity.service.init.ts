
import { clarityProjectId } from '@/config/features.config';
import clarity from '@microsoft/clarity';

/**
 * Never a phone number, email or name: the privacy policy describes Clarity as
 * usage statistics, and the internal id is enough to follow a session.
 */
export interface UserIdentification {
  userId?: string;
  roles?: string[];
  selectedRole?: string;
  invitationStatus?: string;
}

export interface CustomTags {
  userRole?: string;
  roleStatus?: string;
  userType?: string;
  isAuthenticated?: boolean;
  profileComplete?: boolean;
  [key: string]: string | boolean | number | undefined;
}

/**
 * Every call below is a no-op unless this deployment has a project and the code
 * runs in a browser, so callers never check the configuration themselves.
 */
const canTrack = () => clarityProjectId !== null && typeof window !== 'undefined';

export function initClarity() {
  if (clarityProjectId && canTrack()) clarity.init(clarityProjectId);
}

export function identifyUser(userInfo: UserIdentification) {
  if (!canTrack()) return;
  
  try {
    // Set user ID for session tracking
    if (userInfo.userId) {
      clarity.identify(userInfo.userId);
      
      // Set additional user properties using setTag
      if (userInfo.roles?.length) {
        clarity.setTag('roles', userInfo.roles.join(','));
      }
      if (userInfo.selectedRole) {
        clarity.setTag('selectedRole', userInfo.selectedRole);
      }
      if (userInfo.invitationStatus) {
        clarity.setTag('invitationStatus', userInfo.invitationStatus);
      }
    }
  } catch (error) {
    console.warn('Clarity user identification failed:', error);
  }
}

export function setCustomTags(tags: CustomTags) {
  if (!canTrack()) return;
  
  try {
    // Use setTag method for each tag
    Object.entries(tags).forEach(([key, value]) => {
      if (value !== undefined && value !== null) {
        clarity.setTag(key, String(value));
      }
    });
  } catch (error) {
    console.warn('Clarity custom tags failed:', error);
  }
}

export function trackEvent(eventName: string, customProperties?: Record<string, string | number | boolean | undefined>) {
  if (!canTrack()) return;
  
  try {
    clarity.event(eventName);
    
    // Set additional properties as custom tags if provided
    if (customProperties) {
      setCustomTags(customProperties);
    }
  } catch (error) {
    console.warn('Clarity event tracking failed:', error);
  }
}