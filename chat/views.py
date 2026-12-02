import json
import anthropic

from dotenv import load_dotenv
from django.shortcuts import render
from django.http import JsonResponse
from django.views.decorators.http import require_POST
from .models import ChatSession, ChatMessage


# Load the API key from .env
load_dotenv()

# Create connection to Anthropic
client = anthropic.Anthropic()


def home(request):
    return render(request, "chat/index.html")

def get_chat_history(request):
    sessions = ChatSession.objects.order_by("-created_at")

    history = []

    for session in sessions:
        history.append({
            "id": session.id,
            "title": session.title,
        })

    return JsonResponse({"history": history})

def get_chat_messages(request, session_id):
    session = ChatSession.objects.get(id=session_id)

    messages = []

    for message in session.messages.all():
        messages.append({
            "role": message.role,
            "content": message.content
        })

    return JsonResponse({"messages": messages})


@require_POST
def chat_api(request):
    data = json.loads(request.body)
    user_message = data.get("message", "")

    # Find an existing conversation or create a new one
    session_id = data.get("session_id")

    if session_id:
        session = ChatSession.objects.filter(id=session_id).first()
    else:
        session = None

    if session is None:
        session = ChatSession.objects.create(
            title=user_message[:50] or "New Chat"
        )

    # Save the user's message
    ChatMessage.objects.create(
        session=session,
        role="user",
        content=user_message
    )

    # Send message to Claude
    response = client.messages.create(
        model="claude-sonnet-5",
        max_tokens=500,
        messages=[
            {"role": "user", "content": user_message}
        ]
    )

    bot_reply = "".join(
      block.text
      for block in response.content
      if block.type == "text"
)

    # Save Claude's reply
    ChatMessage.objects.create(
        session=session,
        role="assistant",
        content=bot_reply
    )

    return JsonResponse({
        "reply": bot_reply,
        "session_id": session.id
    })


@require_POST
def delete_chat(request, session_id):
    session = ChatSession.objects.filter(id=session_id).first()

    if session is None:
        return JsonResponse(
            {"error": "Chat not found"},
            status=404
        )

    session.delete()

    return JsonResponse({"success": True})