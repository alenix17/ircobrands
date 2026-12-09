let hasReloadedWithClientId = false;
let currentAuthToken = null;
let channelId = null;
let connectUri = null;
const iframeDisabledClientId = "https://apps.mypurecloud.de/crm/embeddableFramework.html?dedicatedLoginWindow=true&orgName=psemeaconsulting07&provider=okta&orgName=psemeaconsulting07&target=87d3fd92-ccfa-4f4c-92a0-9779fc458b32&prompt=";
const iframeEnabledClientId = "https://apps.mypurecloud.de/crm/embeddableFramework.html?enableFrameworkClientId=true&dedicatedLoginWindow=true&orgName=psemeaconsulting07&provider=okta&orgName=psemeaconsulting07&target=87d3fd92-ccfa-4f4c-92a0-9779fc458b32&prompt=";
let isReloadQueued = false;
let gsocket = null;



document.addEventListener('DOMContentLoaded', async function(){
    
    document.getElementById("clickToDial").addEventListener("click", clickToDial);
    document.getElementById("addAssociation").addEventListener("click", addAssociation);
    document.getElementById("addAttribute").addEventListener("click", addAttribute);
    document.getElementById('addTransferContext').addEventListener("click", addTransferContext);
    document.getElementById('updateUserStatus').addEventListener("click", updateUserStatus);
    document.getElementById('pickupInteraction').addEventListener("click", updateInteractionState);
    document.getElementById('securePauseInteraction').addEventListener("click", updateInteractionState);
    document.getElementById('disconnectInteraction').addEventListener("click", updateInteractionState);
    document.getElementById('holdInteraction').addEventListener("click", updateInteractionState);
    document.getElementById('muteInteraction').addEventListener("click", updateInteractionState);
    document.getElementById('updateAudioConfiguration').addEventListener("click", updateAudioConfiguration);
    document.getElementById('sendCustomNotification').addEventListener("click", sendCustomNotification);
    
    document.getElementById('view-interactionList').addEventListener("click", setView);
    document.getElementById('view-calllog').addEventListener("click", setView);
    document.getElementById('view-newInteraction').addEventListener("click", setView);
    document.getElementById('view-callback').addEventListener("click", setView);
    document.getElementById('view-settings').addEventListener("click", setView);


    window.addEventListener("message", async function(event) {
        let message;
        try {
           message = typeof event.data === "string" ? JSON.parse(event.data) : event.data;
           console.log("ALG FWK * : " + JSON.stringify(message));
        } catch (e) {
           return;
        }
        if(message){
            if(message.type == "screenPop"){
                document.getElementById("screenPopPayload").value = event.data;
            } else if(message.type == "processCallLog"){
                document.getElementById("processCallLogPayLoad").value = event.data;
                console.log("PLK: " + event.data);
            } else if(message.type == "openCallLog"){
                document.getElementById("openCallLogPayLoad").value = event.data;
            } else if(message.type == "interactionSubscription"){
                document.getElementById("interactionSubscriptionPayload").value = event.data
                console.log("FWK: " + event.data);
                if(message.data.category == "connect") {
                    let convId = message.data.interaction.id;
                    await MakeGetConversationDetails(currentAuthToken, convId);
                    await subscribeTopic(currentAuthToken, channelId, convId);
                }
            } else if(message.type == "userActionSubscription"){
                if(!hasReloadedWithClientId && message.data.category == "login") {
                    hasReloadedWithClientId = true;
                    const iframe = document.getElementById("softphone");
                    //await handleLoginReload(iframeEnabledClientId);
                    //iframe.src = "https://apps.mypurecloud.de/crm/embeddableFramework.html?enableFrameworkClientId=true&dedicatedLoginWindow=true&orgName=psemeaconsulting07&provider=okta&orgName=psemeaconsulting07&target=87d3fd92-ccfa-4f4c-92a0-9779fc458b32&prompt=";
                    //console.log("FWK GUI LOGIN: IFRAME RELOADED");
                    //document.getElementById("softphone").contentWindow.postMessage(JSON.stringify({
                    //  type: 'getToken',
                    //  data: ' '
                    //}), "*");
                    document.getElementById("softphone").contentWindow.postMessage(JSON.stringify({
                      type: 'getAuthToken',
                      data: ' '
                    }), "*");
                    console.log("FWK GUI LOGIN: IFRAME RELOADED");

                }
                else if(message.data.category == "logout") {
                    hasReloadedWithClientId = false;
                    const iframe = document.getElementById("softphone");
                    console.log("FWK GUI LOGOUT...");
                    await unsubscribeChannel(currentAuthToken, channelId);
                    connectUri = null;
                    channelId = null;
                    //await waitUntilTokenRevoked(currentAuthToken);
                    document.getElementById("accessToken").innerHTML = currentAuthToken;
                    waitUntilTokenRevoked(currentAuthToken).then(function () {
                       currentAuthToken = null;
                       document.getElementById("accessToken").innerHTML = currentAuthToken;
                    });
                    currentAuthToken = null;
                    console.log("ALG *** : IFRAME RELOADED");
                }
                document.getElementById("userActionSubscriptionPayload").value = event.data;
            } else if(message.type == "notificationSubscription"){
                document.getElementById("notificationSubscriptionPayload").value = event.data;
                console.log("NFK: " + event.data);
            } else if(message.type == "contactSearch") {
                document.getElementById("searchText").innerHTML = ": " + message.data.searchString;
                sendContactSearch();
            }
            else if(message.type == "genesysAuthToken") {
               console.log("ALG *** Genesys Cloud Auth Token: " + message);
               document.getElementById("accessToken").innerHTML = message.token;
               currentAuthToken = message.token;
            }
            else if(message.type == "authTokenResponse") {
               console.log("ALG *** Genesys Cloud Auth Token Intesa Sanpaolo Svil: " + message);
               document.getElementById("accessToken").innerHTML = message.data;
               currentAuthToken = message.data;
               connectUri = await subscribeChannel(currentAuthToken);
               if(connectUri) {
                   gsocket = await CreateNoficationApiSocket(connectUri);
                   gsocket.addEventListener("open", () => {
                        console.log("Notification API Websocket CONNECTED");
                        pingInterval = setInterval(() => {
                              log(`SENT: ping: ${counter}`);
                              gsocket.send("{\"message\": \"ping\"}");
                        }, 15000);
                   });
                   gsocket.addEventListener("message", async function (evt) {
                       const gevent = JSON.parse(evt.data);
                       if(gevent.topicName == "channel.metadata" && gevent.eventBody.message == "WebSocket Heartbeat") {
                          await gsocket.send("{\"message\": \"heartbeat response\"}");
                       }
                       else {
                          console.log(JSON.stringify(gevent));
                       }
                   });
                   gsocket.addEventListener("close", () => {
                       console.log("Notification API Websocket Closed");
                   });
               }
            }

        }
    });

    function clickToDial() {
        console.log('process click to dial');
        let myAttribues = {
            PT_TransferContext: 'Clic2Call'
        };
        let clkPayload = {
            number: '+393346057893',
            type: 'call',
            autoPlace: true,
            queueId: '1b4b70d2-20df-4cf2-9de0-e83437775061',
            attributes: myAttribues,
        };

        document.getElementById("softphone").contentWindow.postMessage(JSON.stringify({
            type: 'clickToDial',
            data: clkPayload
        }), "*");
        
    }

    function addAssociation() {
        console.log('process add association');
        document.getElementById("softphone").contentWindow.postMessage(JSON.stringify({
            type: 'addAssociation',
            data: JSON.parse(document.getElementById("associationPayload").value)
        }), "*");
    }

    function addAttribute() {
        console.log('process add attribute');
        document.getElementById("softphone").contentWindow.postMessage(JSON.stringify({
            type: 'addAttribute',
            data: JSON.parse(document.getElementById("attributePayload").value)
        }), "*");
    }

    function addTransferContext() {
        console.log('process add Transfer Context');
        document.getElementById("softphone").contentWindow.postMessage(JSON.stringify({
            type: 'addTransferContext',
            data: JSON.parse(document.getElementById("transferContextPayload").value)
        }), "*");
    }

    function sendContactSearch() {
        console.log('process add Search Context');
        document.getElementById("softphone").contentWindow.postMessage(JSON.stringify({
            type: 'sendContactSearch',
            data: JSON.parse(document.getElementById("contactSearchPayload").value)
        }), "*");
    }

    function updateUserStatus() {
        console.log('process user status update');
        document.getElementById("softphone").contentWindow.postMessage(JSON.stringify({
            type: 'updateUserStatus',
            data: { id:document.getElementById("statusDropDown").value }
        }), "*");
    }

    function updateInteractionState(event) {
        console.log('process interaction state change');
        var lastInteractionPayload = JSON.parse(document.getElementById("interactionSubscriptionPayload").value);
        var interactionId;
        if (lastInteractionPayload.data.interaction.old){
            interactionId = lastInteractionPayload.data.interaction.old.id;
        }else {
            interactionId = lastInteractionPayload.data.interaction.id;
        }
        let partContext = {
            transferTarget: 'f9346a4f-579b-4677-a4e8-a8a6d8ebc534',
            transferTargetType: 'queueId'
        };
        let payload = {
            action: event.target.outerText,
            id: interactionId,
            participantContext: partContext
        };
        document.getElementById("softphone").contentWindow.postMessage(JSON.stringify({
            type: 'updateInteractionState',
            data: payload
        }), "*");
    }

    function updateAudioConfiguration(){
        console.log('Update Audio Configuration');
        var payload = {
            call: document.getElementById('audio-call').checked,
            chat: document.getElementById('audio-chat').checked,
            email: document.getElementById('audio-email').checked,
            callback: document.getElementById('audio-callback').checked,
            message: document.getElementById('audio-message').checked,
            voicemail: document.getElementById('audio-voicemail').checked
        }
        document.getElementById("softphone").contentWindow.postMessage(JSON.stringify({
            type: 'updateAudioConfiguration',
            data: payload
        }), "*");
    }


    function setView(event) {
        console.log('process view update');
        let payload = {
            type:"main", 
            view: {
                name:event.target.outerText
            }
        };
        document.getElementById("softphone").contentWindow.postMessage(JSON.stringify({
            type: 'setView',
            data: payload
        }), "*");
    }

    function sendCustomNotification(){
        console.log('Send Custom User Notification');
        var payload = {
            message: document.getElementById('customNotificationMessage').value,
            type: document.getElementById('notificationType').value,  
            timeout: document.getElementById('notificationTimeout').value
        };
        document.getElementById("softphone").contentWindow.postMessage(JSON.stringify({
            type: 'sendCustomNotification',
            data: payload
        }), "*");
    }
})

async function CreateNoficationApiSocket(uri)
{
    let mywebsocket = null;
    try {
        mywebsocket = new WebSocket(uri);
    }
    catch(err) {
        console.log("WebSocket error");
    }
    return mywebsocket;  
}
async function MakeGetConversationDetails(token, conversationId)
{
    const checkUrl = "https://api.mypurecloud.de/api/v2/analytics/conversations/" + conversationId + "/details";
    let response = null;
    try {
        response = await fetch(checkUrl, {
            method: "GET",
            headers: {
                "Host": "api.mypurecloud.de",
                "Authorization": "Bearer " + token,
                "Content-Type": "application/json"
            }
        });
        let ret = await response.json();
        if(response.status === 200) {
           console.warn("ALG GetConversationDetails:\n" + JSON.stringify(ret));
        }
        else {
           console.warn("ALG GetConversationDetails error:\n" + JSON.stringify(ret));
        }
    }
    catch(err) {
        console.warn("ALG GetConversationDetails: " + response.statusText);
    }
    return;
}

async function subcribeChannel(token) {
    const checkUrl = "/api/v2/notifications/channels";
    let response = null;
    let connectUri = null;
    
    try {
        response = await fetch(checkUrl, {
            method: "POST",
            headers: {
                "Host": "api.mypurecloud.de",
                "Authorization": "Bearer " + token,
                "Content-Type": "application/json"
            }
        });
        let ret = await response.json();
        if(response.status === 200) {
           connectUri = ret.connectUri;
           channelId = ret.id;
           channelExpire = ret.expires;
        }
        else {
           console.warn("ALG Notification Channel error:\n" + JSON.stringify(ret));
        }
    }
    catch(err) {
        console.warn("ALG Notification Channel error: " + response.statusText);
    }
    return connectUri;
}

async function unsubcribeChannel(token, channelId) {
    const checkUrl = "/api/v2/notifications/channels/" + channelId + "/subscriptions";
    let response = null;
    
    try {
        response = await fetch(checkUrl, {
            method: "DELETE",
            headers: {
                "Host": "api.mypurecloud.de",
                "Authorization": "Bearer " + token,
                "Content-Type": "application/json"
            }
        });
        let ret = await response.json();
        if(response.status === 200) {
           console.warn("ALG Notification Channel Unsubscribed:\n" + JSON.stringify(ret));
        }
        else {
           console.warn("ALG Notification Channel error:\n" + JSON.stringify(ret));
        }
    }
    catch(err) {
        console.warn("ALG Notification Channel error: " + response.statusText);
    }
    return;
}


async function subcribeTopic(token, channelId, convId) {
    const checkUrl = "api/v2/notifications/channels/" + channelId + "/subscriptions?ignoreErrors=false";
    const topicId = "v2.conversations." + convId + ".transcription";
    let response = null;
    
    try {
        response = await fetch(checkUrl, {
            method: "POST",
            headers: {
                "Host": "api.mypurecloud.de",
                "Authorization": "Bearer " + token,
                "Content-Type": "application/json"
            },
            body: {
                [{"id": topicId,"state": "Permitted"}]
            }
        });
        let ret = await response.json();
        if(response.status === 200) {
           console.warn("ALG Topic subscribed\n" + JSON.stringify(ret));
        }
        else {
           console.warn("ALG Subscribe Topic Error:\n" + JSON.stringify(ret));
        }
    }
    catch(err) {
        console.warn("ALG Subscribe Topic error: " + response.statusText);
    }
    return;
}


async function waitUntilTokenRevoked(token) {
    const checkUrl = "https://api.mypurecloud.de/api/v2/tokens/me";
    const iframe = document.getElementById("softphone");

    for (let attempt = 0; attempt < 15; attempt++) {
        try {
            const response = await fetch(checkUrl, {
                method: "GET",
                headers: {
                    "Authorization": "Bearer " + token,
                    "Content-Type": "application/json"
                }
            });

            if (response.status === 401) {
                console.log("ALG Logout confirmed: Token is officially revoked.");
                await new Promise(resolve => setTimeout(resolve, 300));
                break;
            }
        } catch (err) {
            // Network error or CORS block
        }
        // Wait 300ms before checking again
        await new Promise(resolve => setTimeout(resolve, 300));
    }
    //executeIframeReload(iframeDisabledClientId);
    return false;
}

function executeIframeReload(ifsrc) {
    // Reassigning src works safely for both same-origin and cross-origin iframes
    const iframe = document.getElementById("softphone");
    iframe.src = ifsrc;
    console.log("FWK GUI LOGIN: IFRAME RELOADED");
}

async function handleLoginReload(ifsrc) {
   try {
     const permissionStatusMic = await navigator.permissions.query({ name: 'microphone' });
     const permissionStatusCam = await navigator.permissions.query({ name: 'camera' });
     const permissionStatusGeo = await navigator.permissions.query({ name: 'geolocation' });
     const permissionStatusNot = await navigator.permissions.query({ name: 'notifications' });

     // If the consent dialog is open or hasn't been answered yet
     if (permissionStatusMic.state === 'prompt' || permissionStatusCam.state === 'prompt' ||
           permissionStatusGeo.state === 'prompt' || permissionStatusNot.state === 'prompt') {
        //if (isReloadQueued) return; // Prevent duplicate listeners
        isReloadQueued = true;

        permissionStatusMic.onchange = () => {
        // Trigger the reload as soon as the user clicks "Allow" or "Block"
        if (permissionStatusMic.state !== 'prompt') {
            console.warn('ALG * Permissions API microphone:', permissionStatusMic.state);
            isReloadQueued = false;
            permissionStatusMic.onchange = null;
            executeIframeReload(ifsrc);
            document.getElementById("softphone").contentWindow.postMessage(JSON.stringify({
                type: 'getToken',
                data: ' '
            }), "*");
        }
        };
        permissionStatusCam.onchange = () => {
        // Trigger the reload as soon as the user clicks "Allow" or "Block"
        if (permissionStatusCam.state !== 'prompt') {
            permissionStatusCam.onchange = null;
        }
        };
        permissionStatusGeo.onchange = () => {
        // Trigger the reload as soon as the user clicks "Allow" or "Block"
        if (permissionStatusGeo.state !== 'prompt') {
            permissionStatusGeo.onchange = null;
        }
        };
        permissionStatusNot.onchange = () => {
        // Trigger the reload as soon as the user clicks "Allow" or "Block"
        if (permissionStatusNot.state !== 'prompt') {
            permissionStatusNot.onchange = null;
        }
        };
        console.warn('ALG * Permissions API microphone:', permissionStatusMic.state);
        console.warn('ALG * Permissions API camera:', permissionStatusCam.state);
        console.warn('ALG * Permissions API geolocation:', permissionStatusGeo.state);
        console.warn('ALG * Permissions API notifications:', permissionStatusNot.state);

        /*
        if(permissionStatusMic.state !== 'prompt' && permissionStatusCam.state !== 'prompt' &&
             permissionStatusGeo.state !== 'prompt' && permissionStatusNot.state !== 'prompt') {
           isReloadQueued = false;
           executeIframeReload(ifsrc);
        }
        */
        return;
   }
   } catch (err) {
      // Fallback for browsers where Permissions API doesn't support 'microphone'
    console.warn('Permissions API check skipped:', err);
   }
   // Permission is already 'granted' or 'denied' — safe to reload immediately
   executeIframeReload(ifsrc);
}

