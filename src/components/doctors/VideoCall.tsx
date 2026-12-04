import React, { useEffect, useRef, useState } from 'react';
import { PhoneOff, ExternalLink, Copy, CheckCircle } from 'lucide-react';
import Button from '../ui/Button';

interface VideoCallProps {
  meetingLink: string;   // full Jitsi URL e.g. https://meet.jit.si/ABCDE
  roomName?: string;     // display name for the room
  displayName: string;   // participant's display name
  onEndCall: () => void;
}

declare global {
  interface Window {
    JitsiMeetExternalAPI: any;
  }
}

const JITSI_DOMAIN = 'meet.jit.si';

const VideoCall: React.FC<VideoCallProps> = ({
  meetingLink,
  roomName,
  displayName,
  onEndCall,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const apiRef = useRef<any>(null);
  const [loaded, setLoaded] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Extract just the room ID from the full URL
  const room = meetingLink
    .replace(/^https?:\/\/meet\.jit\.si\//, '')
    .split('#')[0]
    .trim();

  useEffect(() => {
    // Inject the Jitsi iFrame SDK script if not already present
    const existing = document.getElementById('jitsi-sdk');
    if (existing) {
      initJitsi();
      return;
    }

    const script = document.createElement('script');
    script.id = 'jitsi-sdk';
    script.src = 'https://meet.jit.si/external_api.js';
    script.async = true;
    script.onload = () => initJitsi();
    script.onerror = () => setError('Failed to load Jitsi SDK. Check your internet connection.');
    document.head.appendChild(script);

    return () => {
      apiRef.current?.dispose();
    };
  }, []);

  const initJitsi = () => {
    if (!containerRef.current || !window.JitsiMeetExternalAPI) return;

    try {
      apiRef.current = new window.JitsiMeetExternalAPI(JITSI_DOMAIN, {
        roomName: room,
        parentNode: containerRef.current,
        width: '100%',
        height: 520,
        userInfo: {
          displayName,
        },
        configOverwrite: {
          prejoinPageEnabled: false,          // skip the pre-join lobby
          requireDisplayName: false,
          startWithAudioMuted: false,
          startWithVideoMuted: false,
          disableModeratorIndicator: false,
          enableWelcomePage: false,
          disableDeepLinking: true,
        },
        interfaceConfigOverwrite: {
          SHOW_JITSI_WATERMARK: false,
          SHOW_WATERMARK_FOR_GUESTS: false,
          SHOW_BRAND_WATERMARK: false,
          TOOLBAR_BUTTONS: [
            'microphone', 'camera', 'closedcaptions', 'desktop',
            'fullscreen', 'fodeviceselection', 'hangup', 'chat',
            'settings', 'raisehand', 'videoquality', 'tileview',
          ],
        },
      });

      apiRef.current.addEventListeners({
        readyToClose: () => {
          apiRef.current?.dispose();
          onEndCall();
        },
        videoConferenceJoined: () => setLoaded(true),
        videoConferenceLeft: () => onEndCall(),
      });
    } catch (e) {
      setError('Could not start the video call. Please use the direct link below.');
    }
  };

  const copyLink = () => {
    navigator.clipboard.writeText(meetingLink);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  if (error) {
    return (
      <div className="bg-gray-900 rounded-lg p-8 text-center text-white space-y-4">
        <p className="text-red-400">{error}</p>
        <p className="text-sm text-gray-400">Use the direct link to join from your browser:</p>
        <div className="flex items-center justify-center space-x-2">
          <code className="text-xs bg-gray-800 px-3 py-2 rounded text-green-400 break-all">
            {meetingLink}
          </code>
        </div>
        <div className="flex justify-center space-x-3">
          <Button size="sm" onClick={() => window.open(meetingLink, '_blank')}>
            <ExternalLink size={14} className="mr-1" /> Open in Browser
          </Button>
          <Button size="sm" variant="ghost" onClick={copyLink}>
            {copied ? <CheckCircle size={14} className="mr-1" /> : <Copy size={14} className="mr-1" />}
            {copied ? 'Copied!' : 'Copy Link'}
          </Button>
        </div>
        <Button variant="secondary" size="sm" onClick={onEndCall}>
          <PhoneOff size={14} className="mr-1" /> Close
        </Button>
      </div>
    );
  }

  return (
    <div className="bg-gray-900 rounded-lg overflow-hidden">
      {/* Loading state shown until Jitsi fires videoConferenceJoined */}
      {!loaded && (
        <div className="flex flex-col items-center justify-center h-32 text-white space-y-3">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-white" />
          <p className="text-sm text-gray-300">Starting video call…</p>
        </div>
      )}

      {/* Jitsi mounts here */}
      <div ref={containerRef} className={loaded ? 'block' : 'hidden'} />

      {/* Fallback bar below the embed */}
      <div className="bg-gray-800 px-4 py-2 flex items-center justify-between">
        <span className="text-xs text-gray-400 truncate max-w-xs">{meetingLink}</span>
        <div className="flex space-x-2">
          <button onClick={copyLink} className="text-gray-400 hover:text-white transition-colors">
            {copied ? <CheckCircle size={14} /> : <Copy size={14} />}
          </button>
          <button
            onClick={() => window.open(meetingLink, '_blank')}
            className="text-gray-400 hover:text-white transition-colors"
          >
            <ExternalLink size={14} />
          </button>
        </div>
      </div>
    </div>
  );
};

export default VideoCall;
