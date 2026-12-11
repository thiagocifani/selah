# A stand-in for Anthropic::Client that records requests and replays canned
# responses, mirroring the call shape `client.beta.messages.create(**params)`.
class FakeAnthropic
  Block = Struct.new(:type, :text, keyword_init: true)
  Message = Struct.new(:content, :stop_reason, keyword_init: true)

  attr_reader :requests

  # reply: a Hash/String for the text block, an Exception to raise, or a Message.
  def initialize(reply, stop_reason: :end_turn)
    @reply = reply
    @stop_reason = stop_reason
    @requests = []
  end

  def beta = self
  def messages = self

  def create(**params)
    @requests << params
    raise @reply if @reply.is_a?(Exception)
    return @reply if @reply.is_a?(Message)

    text = @reply.is_a?(String) ? @reply : @reply.to_json
    Message.new(
      content: [ Block.new(type: :thinking, text: nil), Block.new(type: :text, text: text) ],
      stop_reason: @stop_reason
    )
  end
end
