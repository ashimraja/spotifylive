/**
 * The page inside the video WebView: YouTube's own IFrame player with its own
 * controls and nothing drawn over it.
 * https://developers.google.com/youtube/iframe_api_reference
 */

/** YouTube identifies an embedding app by an https address made from its app id. */
export const PLAYER_ORIGIN = 'https://com.nocturne.player';

export type PlayerMessage = { type: 'ready' } | { type: 'state'; state: number } | { type: 'error'; code: number };

export const isVideoId = (id: string): boolean => /^[A-Za-z0-9_-]{11}$/.test(id);

export function playerHtml(videoId: string): string {
  if (!isVideoId(videoId)) throw new Error('Not a YouTube video id');
  return `<!doctype html><html><head>
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="referrer" content="strict-origin-when-cross-origin">
<style>html,body,#player{margin:0;width:100%;height:100%;background:#000;border:0;overflow:hidden}</style>
</head><body><div id="player"></div><script>
var player;
function send(m){window.ReactNativeWebView.postMessage(JSON.stringify(m))}
function onYouTubeIframeAPIReady(){
  player=new YT.Player('player',{videoId:'${videoId}',
    playerVars:{playsinline:1,autoplay:1,rel:0,origin:'${PLAYER_ORIGIN}',widget_referrer:'${PLAYER_ORIGIN}'},
    events:{
      onReady:function(){send({type:'ready'})},
      onStateChange:function(e){send({type:'state',state:e.data})},
      onError:function(e){send({type:'error',code:e.data})}
    }});
}
function pauseVideo(){if(player&&player.pauseVideo)player.pauseVideo()}
var tag=document.createElement('script');
tag.src='https://www.youtube.com/iframe_api';
tag.onerror=function(){send({type:'error',code:0})};
document.body.appendChild(tag);
</script></body></html>`;
}

export function playerErrorMessage(code: number): string {
  switch (code) {
    case 0:
      return "YouTube can't be reached. Check your connection.";
    case 100:
      return 'This video was removed or made private.';
    case 101:
    case 150:
      return 'The owner allows this video only on YouTube itself.';
    default:
      return "YouTube can't play this video here.";
  }
}
