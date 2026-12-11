# Enhanced Clarity Analytics Implementation

This implementation provides comprehensive user tracking and custom tagging for Microsoft Clarity.

## Features

### 1. User Identification & Session Tracking
- **Automatic user identification** when users log in
- **Role-based identification** to understand user types
- **Session continuity** across page navigation

### 2. Custom Tags for User Segmentation
- **Role-based tags**: `userRole`, `roleStatus`
- **Authentication state**: `isAuthenticated`, `profileComplete`
- **User metadata**: `totalRoles`, `hasProfile`
- **Dynamic tagging** based on user actions

## Usage

### Basic Setup
Set `NEXT_PUBLIC_CLARITY_PROJECT_ID` to the id from https://clarity.microsoft.com/ before
building the PWA. It is inlined at build time, so changing it needs a rebuild. Empty means
analytics is off. A value that cannot be an id, such as a leftover placeholder, also counts
as off and prints a build warning.

`clarityProjectId` in `src/config/features.config.ts` is the only place that reads the
variable. The functions in `clarity.service.init.ts` do nothing when it is `null`, so callers
need no check.

### Custom Event Tracking
```tsx
function MyComponent() {
  const { trackCustomEvent, updateUserTags } = useClarityTracking();

  const handleAction = () => {
    trackCustomEvent('button_click', {
      buttonName: 'cta_button',
      location: 'header'
    });
  };

  return <button onClick={handleAction}>Click Me</button>;
}
```

### Direct API Usage
```tsx

// Track events
trackEvent('custom_action', { property: 'value' });

// Set custom tags
setCustomTags({
  userSegment: 'premium',
  feature: 'enabled'
});

// Identify user (usually done automatically)
identifyUser({
  userId: 'user123',
  roles: ['manager'],
  selectedRole: 'manager'
});
```

## Tracked Data

### User Properties
- `userId`: Unique user identifier
- `roles`: All user roles (comma-separated)
- `selectedRole`: The account's platform role (`admin` or `user`); switching panels does not change it
- `invitationStatus`: Role invitation status

### Custom Tags
- `userRole`: Current user role (guest, manager, etc.)
- `workspace`: The dashboard panel open (`admin`, `agency` or `partner`), set by `DashboardLayout`
- `roleStatus`: Invitation status (pending, accepted, awaiting_profile_completion)
- `isAuthenticated`: Boolean authentication state
- `profileComplete`: Whether user has completed profile
- `totalRoles`: Number of roles user has
- `hasProfile`: Whether user has profile information

### Page View Data
- Manual page view tracking available via `trackEvent`
- Custom event tracking with contextual data

## Key Benefits

1. **Better User Insights**: Track user journeys across different roles and states
2. **Segmentation**: Filter sessions by role, authentication status, profile completion
3. **Manual Event Tracking**: Track specific user interactions and events
4. **Contextual Data**: Every event includes relevant user context
5. **Error Resilience**: All tracking wrapped in try-catch blocks
6. **Development Safety**: Tracking disabled in development environment

## Privacy & Performance

- Only tracks in production environment
- Anonymous until sign-in; after that, only the internal user id and roles
- Minimal performance impact with lazy loading
- Never send a phone number, email or name, in `identifyUser`, tags or events

## Debugging

To verify tracking is working:
1. Open browser developer tools
2. Check network tab for Clarity requests
3. Look for `clarity.ms` requests
4. Events and tags should appear in Clarity dashboard within 5-10 minutes
