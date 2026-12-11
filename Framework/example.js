let hasReloadedWithClientId = false;
let currentAuthToken = null;
let currentRecordingState = null;
let displayRecordingState = false;
let connectUri = null;
let channelId = null;
let channelExpire = null;
let gsocket = null;

document.addEventListener('DOMContentLoaded', function(){
    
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
                    if(message.data.interaction.isCallback == true || message.data.interaction.isEmail == true ||
                        message.data.interaction.isMessage == true || message.data.interaction.isChat == true || 
                        message.data.interaction.isVoicemail == true ) {
                        //|| message.data.interaction.isInternal == true) {
                       displayRecordingState = false;
                       return;
                    }
                    else {
                       displayRecordingState = true;
                    }    
                    let convId = message.data.interaction.id;
                    currentRecordingState = message.data.interaction.recordingState;
                    notifyRecordingStatus(currentRecordingState, true, null);
                    document.getElementById("transcript_events").innerHTML = "";
                    //await MakeGetConversationDetails(currentAuthToken, convId);
                    await subscribeTopic(currentAuthToken, channelId, convId);
                } 
                if(message.data.category == "disconnect" && currentRecordingState != null) {
                   notifyRecordingStatus(currentRecordingState, false, null);
                   currentRecordingState = null;
                   displayRecordingState = false;
                }
                if(message.data.category == "acw" && currentRecordingState != null) {
                   notifyRecordingStatus(currentRecordingState, false, null);
                   currentRecordingState = null;
                   displayRecordingState = false;
                }
                if(message.data.category == "change" && message.data.interaction.new.state == "CONNECTED" ) {
                   let tempRecordingState = message.data.interaction.new.recordingState;
                   console.log("ALG * RecordingState: " + tempRecordingState + " Prev: " + currentRecordingState);
                   console.log("ALG * displayRecordingState: " + displayRecordingState + " Addr: " + message.data.interaction.new.displayAddress);
                   if(displayRecordingState == true || (message.data.interaction.new.isCallback == true && 
                                                        message.data.interaction.new.displayAddress !== "")) {
                      if(currentRecordingState != tempRecordingState) {
                         notifyRecordingStatus(tempRecordingState, true, currentRecordingState);
                         currentRecordingState = tempRecordingState;
                      }
                   }
                }
            } else if(message.type == "userActionSubscription"){
                if(!hasReloadedWithClientId && message.data.category == "login") {
                    hasReloadedWithClientId = true;
                    gsocket = null;
                    const iframe = document.getElementById("softphone");
                    //iframe.src = "https://apps.mypurecloud.de/crm/embeddableFramework.html?enableFrameworkClientId=true&dedicatedLoginWindow=true&orgName=psemeaconsulting07&provider=okta&orgName=psemeaconsulting07&target=87d3fd92-ccfa-4f4c-92a0-9779fc458b32&prompt=";
                    console.log("FWK GUI LOGIN: IFRAME RELOADED");
                    document.getElementById("softphone").contentWindow.postMessage(JSON.stringify({
                      type: 'getToken',
                      data: ' '
                    }), "*");
                }
                else if(message.data.category == "logout") {
                    hasReloadedWithClientId = false;
                    const iframe = document.getElementById("softphone");
                    if(!gsocket) {
                        gsocket.close();
                    }
                    console.log("FWK GUI LOGOUT...");
                    await unsubscribeChannel(currentAuthToken, channelId);
                    await waitUntilTokenRevoked(currentAuthToken);
                    connectUri = null;
                    channelId = null;
                    channelExpire = null;
                    currentAuthToken = null;
                    document.getElementById("accessToken").innerHTML = currentAuthToken;
                    //waitUntilTokenRevoked(currentAuthToken).then(function () {
                    //   currentAuthToken = null;
                    //   document.getElementById("accessToken").innerHTML = currentAuthToken;
                    //});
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
               connectUri = await subscribeChannel(currentAuthToken);
               if(connectUri) {
                   console.log("*** Not API: " + connectUri);
                   console.log("*** Not API: " + channelId);
                   console.log("*** Not API: " + channelExpire);
                   //gsocket = CreateNoficationApiSocket(connectUri);
                   gsocket = new WebSocket(connectUri);
                   console.log("ALG websocket created");

                   gsocket.onopen = () => {
                          console.log("Notification API Websocket CONNECTED");
                          setInterval(() => {
                             console.log("SENT: ping:");
                             gsocket.send(JSON.stringify({"message": "ping"}));
                          }, 15000);
                   };
                   gsocket.onmessage = (evt) => {
                         const gevent = JSON.parse(evt.data);
                         if(gevent.topicName == "channel.metadata" && gevent.eventBody.message == "WebSocket Heartbeat") {
                            console.log("ALG: websocket heartbeat");
                            gsocket.send(JSON.stringify({"message": "heartbeat response"}));
                            console.log("ALG: websocket heartbeat response sent");
                         }
                         else {
                            console.log("ALG websocket message:" + JSON.stringify(gevent));
                            if(gevent.hasOwnProperty("eventBody")) {
                               var evtBody = gevent.eventBody;
                               var evtStatus = gevent.eventBody.status;
                               if(evtBody.hasOwnProperty("transcripts")) {
                                  var arrJsonTranscripts = evtBody.transcripts;
                                  for(var idx = 0; idx < arrJsonTranscripts.length; idx++) {
                                     var text = "";
                                     text = arrJsonTranscripts[idx].channel + ": " + arrJsonTranscripts[idx].alternatives[0].decoratedTranscript;
                                     document.getElementById("transcript_events").insertAdjacentHTML("beforeend", "<li>" + text + "</li>");
                                  }
                               }
                               if(evtStatus.hasOwnProperty("status")) {
                                  console.log("Transcription Status: " + evtStatus.status);
                                  if(evtStatus.status == "SESSION_ENDED") {
                                     var text = evtStatus.status + ": offsetMS=" + evtStatus.offsetMs;
                                     document.getElementById("transcript_events").insertAdjacentHTML("beforeend", "<li> --- " + text + " --- </li>");
                                  }
                               }
                            }
                         }
                   };
                   gsocket.onclose = () => {
                        console.log("Notification API Websocket Closed");
                   };
                   gsocket.onerror = (error) => {
                         console.log("ALG Websocket Error");
                   };

                   //InitializeWebSocket(gsocket);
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
            queueId: 'f9346a4f-579b-4677-a4e8-a8a6d8ebc534',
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

function notifyRecordingStatus(value, flag, previous) {
        let notifyType = "WARNING";
        let notifyTimeout = "10000";
        let notifyUpdate = "1000";
        let msg;

        if(previous!= null && flag!= false) {
           msg = "Recording is " + previous;
           if(previous == "none")
              notifyType = "ERROR";
           else if(previous == "paused")
              notifyType = "WARNING";
           else if(previous == "active") 
              notifyType = "SUCCESS";
            var payupdate = {
              message: msg,
              type: notifyType,  
              timeout: notifyUpdate
            };
            document.getElementById("softphone").contentWindow.postMessage(JSON.stringify({
              type: 'sendCustomNotification',
              data: payupdate
            }), "*");
        }

        msg = "Recording is " + value;
        if(value == "none") {
           notifyType = "ERROR";
           notifyTimeout = "0";
        }
        else if(value == "paused") {
           notifyType = "WARNING";
           notifyTimeout = 0;
        }
        else if(value == "active") {
            notifyType = "SUCCESS";
            notifyTimeout = "0";
        }
        if(flag == false) {
           notifyTimeout = "1000";
        }
        
        var payload = {
            message: msg,
            type: notifyType,  
            timeout: notifyTimeout
        };
        document.getElementById("softphone").contentWindow.postMessage(JSON.stringify({
            type: 'sendCustomNotification',
            data: payload
        }), "*");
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
           //console.warn("ALG GetConversationDetails:\n" + JSON.stringify(ret));
           ;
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

async function subscribeChannel(token) {
    const checkUrl = "https://api.mypurecloud.de/api/v2/notifications/channels";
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
        console.warn("ALG Notification Channel error: ");
    }
    return connectUri;
}

async function unsubscribeChannel(token, channelId) {
    const checkUrl = "https://api.mypurecloud.de/api/v2/notifications/channels/" + channelId + "/subscriptions";
    let response = null;

    if(!channelId)
        return;
    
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
        console.warn("ALG Notification Channel error ");
    }
    return;
}

async function subscribeTopic(token, channelId, convId) {
    const checkUrl = "https://api.mypurecloud.de/api/v2/notifications/channels/" + channelId + "/subscriptions?ignoreErrors=true";
    const topicId = "v2.conversations." + convId + ".transcription";
    let response = null;

    if(!channelId) {
       console.warn("ALG * : channel Id Null");
       return;
    }
    console.warn("ALG * : try to subscribe channel");

    try {
        response = await fetch(checkUrl, {
            method: "POST",
            headers: {
                "Host": "api.mypurecloud.de",
                "Authorization": "Bearer " + token,
                "Content-Type": "application/json"
            },
            body: JSON.stringify([{"id": topicId,"state": "Permitted"}])
            
        });
        let ret = await response.json();
        if(response.status === 200) {
           console.warn("ALG Topic subscribed: " + JSON.stringify(ret));
        }
        else {
           console.warn("ALG Subscribe Topic Error: " + JSON.stringify(ret));
        }
    }
    catch(err) {
        console.warn("ALG Subscribe Topic error");
    }
    return;
}

function CreateNoficationApiSocket(uri)
{
    let mywebsocket = null;
    try {
        mywebsocket = new WebSocket(uri);
        console.log("ALG websocket created");
    }
    catch(err) {
        console.log("WebSocket error");
    }
    return mywebsocket;  
}

function InitializeWebsocketListener(ws) {
    gsocket.onopen = () => {
        console.log("Notification API Websocket CONNECTED");
        setInterval(() => {
           console.log("SENT: ping:");
           gsocket.send(JSON.stringify({"message": "ping"}));
        }, 15000);
    };
    gsocket.onmessage = (evt) => {
        const gevent = JSON.parse(evt.data);
        if(gevent.topicName == "channel.metadata" && gevent.eventBody.message == "WebSocket Heartbeat") {
           console.log("ALG: websocket heartbeat");
           gsocket.send(JSON.stringify({"message": "heartbeat response"}));
           console.log("ALG: websocket heartbeat response sent");
        }
        else {
           console.log("ALG websocket message:" + JSON.stringify(gevent));
        }
    };
    gsocket.onclose = () => {
        console.log("Notification API Websocket Closed");
    };
    gsocket.onerror = (error) => {
        console.log("ALG Websocket Error");
    };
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
    //iframe.src = "https://apps.mypurecloud.de/crm/embeddableFramework.html?dedicatedLoginWindow=true&orgName=psemeaconsulting07&provider=okta&orgName=psemeaconsulting07&target=87d3fd92-ccfa-4f4c-92a0-9779fc458b32&prompt=";

    return false;
}
